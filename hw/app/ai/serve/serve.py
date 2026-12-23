#!/usr/bin/env python3
"""SiteGate - upstream ของ NGINX: FastAPI + micro-batching · 1 process ต่อ 1 พอร์ต (รันบนเครื่องที่เช่า)

ปกติเปิดผ่าน launch_2gpu.sh · เปิดเองทีละตัวได้ดังนี้
    CUDA_VISIBLE_DEVICES=0 python serve.py --port 8101 --weights ~/hw/results/train/weights/best.pt --max-batch 32

API (DESIGN หัวข้อ 6)
    POST /v1/detect   {item_id, filename, mime, image_b64} -> {model, raw, answer, infer_ms}
    GET  /v1/health   {status, model, gpu, port, max_batch, ...}
    422 bad_image · 503 busy (คิวเต็ม) · 500 internal

ลำดับงานของ 1 คำขอ
    ถอด base64 และภาพใน thread -> เข้าคิว -> รวมเป็น batch (ครบ MAX_BATCH หรือรอครบ MAX_WAIT_MS) -> GPU -> ตอบ
    ระหว่างที่ GPU ทำงาน คำขอใหม่สะสมในคิว batch ถัดไปจึงใหญ่ขึ้นเองตามโหลด · --max-batch 1 คือทีละรูป (แบบ c1)

ค่า conf_threshold · imgsz · nms_iou · max_det อ่านจาก train-config.json เท่านั้น เพื่อให้ตรงกับตอนเลือก threshold
NGINX ตรวจ API key แล้ว process นี้จึงฟังเฉพาะ 127.0.0.1
"""
from __future__ import annotations

import argparse
import asyncio
import base64
import binascii
import hashlib
import json
import logging
import os
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request  # ต้องอยู่ระดับไฟล์ FastAPI จึงแปลง annotation ของ handler ได้
from fastapi.responses import JSONResponse

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", str(100_000_000))  # กันไฟล์เล็กที่คลายแล้วใหญ่ผิดปกติ
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "eval"))
from metrics import ANSWER_KEYS, RAW_MIN_CONF, boxes_to_answer  # noqa: E402

MODEL_OF = {"best.pt": "trained", "baseline.pt": "baseline"}
MAX_BODY = 32 * 1024 * 1024  # เท่ากับ client_max_body_size
log = logging.getLogger("serve")


def die(msg: str) -> None:
    raise SystemExit(f"[serve] {msg}")


class BadImage(ValueError):
    pass


class Busy(RuntimeError):
    pass


def decode_request(body: bytes):
    """body -> ภาพ BGR (วิธีอ่านเดียวกับที่ Ultralytics อ่านจากไฟล์ตอนเลือก threshold)"""
    import cv2
    import numpy as np

    try:
        data = json.loads(body)
        if data["mime"] not in ("image/jpeg", "image/png"):
            raise BadImage("mime must be image/jpeg or image/png")
        blob = base64.b64decode(data["image_b64"], validate=True)
    except BadImage:
        raise
    except (ValueError, KeyError, TypeError, RecursionError, binascii.Error) as exc:
        raise BadImage(f"invalid request: {type(exc).__name__}") from None
    try:
        image = cv2.imdecode(np.frombuffer(blob, np.uint8), cv2.IMREAD_COLOR) if blob else None
    except cv2.error:
        image = None
    if image is None:
        raise BadImage("cannot decode image")
    return image


class Detector:
    """โมเดล 1 ตัวบน GPU 1 ใบ · เรียกจาก thread เดียวเท่านั้น"""

    def __init__(self, args: argparse.Namespace, cfg: dict):
        import torch
        from ultralytics import YOLO

        if args.device != "cpu" and not torch.cuda.is_available():
            die("torch มองไม่เห็น GPU")
        self.threshold, self.imgsz = float(cfg["conf_threshold"]), int(cfg["imgsz"])
        self.model = YOLO(str(args.weights))
        missing = set(ANSWER_KEYS.values()) - set(self.model.names.values())
        if missing:
            die(f"{args.weights} ไม่มีคลาส {sorted(missing)}")
        self.options = dict(imgsz=self.imgsz, conf=RAW_MIN_CONF - 0.001, iou=float(cfg["nms_iou"]),
                            max_det=int(cfg["max_det"]), device=args.device, verbose=False)

    def warmup(self, max_batch: int) -> None:
        import numpy as np

        blank = np.zeros((self.imgsz, self.imgsz, 3), np.uint8)
        for size in sorted({1, max_batch}):
            self([blank] * size)

    def __call__(self, images: list) -> list[list[dict]]:
        """กรอบของแต่ละภาพตาม schema ของ raw.boxes · แยกกลุ่มตามขนาดภาพ

        ถ้าคละขนาดใน batch เดียว Ultralytics จะเติมขอบต่างจากตอนส่งทีละรูป ผลของภาพจะขึ้นกับเพื่อนร่วม batch
        """
        groups: dict[tuple, list[int]] = {}
        for i, image in enumerate(images):
            groups.setdefault(image.shape[:2], []).append(i)
        out: list[list[dict]] = [[] for _ in images]
        for index in groups.values():
            results = self.model.predict([images[i] for i in index], batch=len(index), **self.options)
            for i, r in zip(index, results):
                for xyxy, conf, cls in zip(r.boxes.xyxy.tolist(), r.boxes.conf.tolist(), r.boxes.cls.tolist()):
                    conf = round(conf, 4)  # ปัดก่อนนับ เพื่อให้คำนวณ answer ซ้ำจาก raw ได้ตรง (K9)
                    if conf >= RAW_MIN_CONF:
                        out[i].append({"cls": r.names[int(cls)], "conf": conf, "xyxy": [round(v, 1) for v in xyxy]})
        return out


class MicroBatcher:
    def __init__(self, infer, max_batch: int, max_wait_ms: float, max_queue: int):
        self.infer, self.max_batch, self.max_wait, self.max_queue = infer, max_batch, max_wait_ms / 1000, max_queue
        self.queue: asyncio.Queue = asyncio.Queue()
        self.gpu = ThreadPoolExecutor(1, thread_name_prefix="gpu")
        self.sizes: Counter = Counter()

    async def submit(self, image) -> tuple[list[dict], float]:
        if self.queue.qsize() >= self.max_queue:
            raise Busy
        future = asyncio.get_running_loop().create_future()
        self.queue.put_nowait((image, future))
        return await future

    async def collect(self) -> list:
        batch = [await self.queue.get()]
        deadline = time.monotonic() + self.max_wait
        while len(batch) < self.max_batch:
            if not self.queue.empty():
                batch.append(self.queue.get_nowait())
                continue
            left = deadline - time.monotonic()
            if left <= 0:
                break
            try:
                batch.append(await asyncio.wait_for(self.queue.get(), left))
            except asyncio.TimeoutError:
                break
        return batch

    async def run(self) -> None:
        loop = asyncio.get_running_loop()
        while True:
            batch = [(image, f) for image, f in await self.collect() if not f.done()]
            if not batch:
                continue
            started = time.monotonic()
            try:
                boxes = await loop.run_in_executor(self.gpu, self.infer, [image for image, _ in batch])
            except Exception as exc:  # batch นี้ล้มเหลว แต่ process ต้องรับงานต่อได้
                log.exception("inference failed (batch %d)", len(batch))
                for _, future in batch:
                    if not future.done():
                        future.set_exception(RuntimeError(type(exc).__name__))
                continue
            self.sizes[len(batch)] += 1
            infer_ms = round((time.monotonic() - started) * 1000, 1)
            for (_, future), found in zip(batch, boxes):
                if not future.done():
                    future.set_result((found, infer_ms))


def build_app(args: argparse.Namespace, detector: Detector):
    batcher: MicroBatcher | None = None
    decoders = ThreadPoolExecutor(args.decode_threads, thread_name_prefix="decode")
    sha256 = hashlib.sha256(args.weights.read_bytes()).hexdigest()

    @asynccontextmanager
    async def lifespan(_app):
        nonlocal batcher
        batcher = MicroBatcher(detector, args.max_batch, args.max_wait_ms, args.max_queue)
        # อุ่นใน thread ของ GPU ก่อนเปิดพอร์ต คำขอแรกจึงไม่ช้าผิดปกติ
        await asyncio.get_running_loop().run_in_executor(batcher.gpu, detector.warmup, args.max_batch)
        task = asyncio.create_task(batcher.run())
        log.warning("ready port=%d model=%s max_batch=%d wait_ms=%g conf=%.2f imgsz=%d sha256=%s", args.port,
                    args.model, args.max_batch, args.max_wait_ms, detector.threshold, detector.imgsz, sha256[:12])
        yield
        task.cancel()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/v1/health")
    async def health():
        images = sum(size * n for size, n in batcher.sizes.items())
        batches = sum(batcher.sizes.values())
        return JSONResponse({
            "status": "ok", "model": args.model, "gpu": args.gpu, "port": args.port,
            "max_batch": args.max_batch, "max_wait_ms": args.max_wait_ms, "weights_sha256": sha256,
            "conf_threshold": detector.threshold, "imgsz": detector.imgsz, "queued": batcher.queue.qsize(),
            "images": images, "batches": batches, "mean_batch": round(images / batches, 2) if batches else 0,
        })

    @app.post("/v1/detect")
    async def detect(request: Request):
        try:
            body = await request.body()
            if len(body) > MAX_BODY:
                raise BadImage("body too large")
            image = await asyncio.get_running_loop().run_in_executor(decoders, decode_request, body)
            boxes, infer_ms = await batcher.submit(image)
        except BadImage as exc:
            return JSONResponse({"error": "bad_image", "detail": str(exc)}, 422)
        except Busy:
            return JSONResponse({"error": "busy"}, 503)
        except RuntimeError:
            return JSONResponse({"error": "internal"}, 500)
        return JSONResponse({
            "model": args.model,
            "raw": {"boxes": boxes, "conf_threshold": detector.threshold, "imgsz": detector.imgsz},
            "answer": boxes_to_answer(boxes, detector.threshold),
            "infer_ms": infer_ms,
        })

    return app


def parse_args() -> argparse.Namespace:
    env, train = os.environ, Path.home() / "hw" / "results" / "train"
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--port", type=int, required=True, help="GPU 0: 8101-8104 · GPU 1: 8201-8204")
    ap.add_argument("--weights", type=Path, default=train / "weights" / "best.pt", help="best.pt หรือ baseline.pt")
    ap.add_argument("--config", type=Path, default=train / "train-config.json")
    ap.add_argument("--max-batch", type=int, default=int(env.get("MAX_BATCH", 32)))
    ap.add_argument("--max-wait-ms", type=float, default=float(env.get("MAX_WAIT_MS", 5)))
    ap.add_argument("--max-queue", type=int, default=int(env.get("MAX_QUEUE", 512)))
    ap.add_argument("--decode-threads", type=int, default=int(env.get("DECODE_THREADS", 2)))
    ap.add_argument("--device", default="0", help="เลข GPU หลัง CUDA_VISIBLE_DEVICES (0 เสมอ) · cpu ใช้ซ้อมเท่านั้น")
    args = ap.parse_args()
    if args.port not in (*range(8101, 8105), *range(8201, 8205)):
        ap.error("พอร์ตต้องเป็น 8101-8104 (GPU 0) หรือ 8201-8204 (GPU 1)")
    if min(args.max_batch, args.max_queue, args.decode_threads) < 1 or args.max_wait_ms < 0:
        ap.error("ค่า batching ต้องเป็นบวก")
    args.gpu = args.port // 100 - 81
    if args.device != "cpu" and env.get("CUDA_VISIBLE_DEVICES") != str(args.gpu):
        ap.error(f"พอร์ต {args.port} อยู่กลุ่ม GPU {args.gpu} ต้องตั้ง CUDA_VISIBLE_DEVICES={args.gpu}")
    for f in (args.weights, args.config):
        if not f.is_file():
            ap.error(f"ไม่พบ {f}")
    args.model = MODEL_OF.get(args.weights.name)
    if args.model is None:
        ap.error("ชื่อไฟล์ weights ต้องเป็น best.pt หรือ baseline.pt (ใช้ตั้งช่อง `model` ในคำตอบ)")
    return args


def main() -> None:
    args = parse_args()
    import uvicorn

    logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(name)s %(message)s")
    detector = Detector(args, json.loads(args.config.read_text(encoding="utf-8")))
    # keep-alive ต้องนานกว่าของ NGINX (60 วินาที) ไม่เช่นนั้น upstream ปิดสายก่อนแล้ว NGINX เจอ connection reset
    uvicorn.run(build_app(args, detector), host="127.0.0.1", port=args.port, log_level="warning", access_log=False,
                timeout_keep_alive=75, timeout_graceful_shutdown=3, backlog=2048)


if __name__ == "__main__":
    main()
