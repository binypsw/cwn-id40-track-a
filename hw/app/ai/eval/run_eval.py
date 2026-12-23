#!/usr/bin/env python3
"""SiteGate - ขั้น M3 และ C2: ส่งภาพผ่าน NGINX แล้วบันทึก predictions.jsonl (รันบนเครื่องที่เช่า ช่วง `eval`)

เปิด serve ด้วย baseline.pt แล้วรัน 2 คำสั่งแรก จากนั้นเปิด serve ด้วย best.pt แล้วรัน 2 คำสั่งหลัง
    export NONCE=... AI_API_KEY=...
    python run_eval.py --set val    --model baseline    # results/train/val_predictions.jsonl
    python run_eval.py --set hidden --model baseline    # results/quality/baseline_predictions.jsonl
    python run_eval.py --set val    --model trained     # เขียนต่อท้าย val_predictions.jsonl
    python run_eval.py --set hidden --model trained     # results/quality/predictions.jsonl

กติกาที่บังคับ: ส่งเข้า NGINX บนเครื่องนี้เท่านั้น · 1 คำขอต่อ 1 ภาพ ไม่ส่งซ้ำ · พร้อมกัน 4 คำขอ · ลำดับ ORDER จาก nonce
รายการที่ไม่สำเร็จบันทึก `error` และ `answer` เป็น null · ชุดวัดผลลับใช้แค่ภาพกับ manifest.csv (ไม่มีเฉลย)
"""
from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import http.client
import json
import os
import shutil
import sys
import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "train")]
from metrics import check_rows, compute_metrics, is_valid_answer, load_jsonl  # noqa: E402
from prep_data import IMAGE_EXT, sha256_file, truth_from_label  # noqa: E402

CONCURRENCY = 4
TIMEOUT_S = 60
HIDDEN_COUNT = 82


def die(msg: str) -> None:
    raise SystemExit(f"[run_eval] {msg}")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def load_items(args) -> list[dict]:
    """[{id, path, truth?}] ตรวจ sha256 ของทุกภาพกับ split.json หรือ manifest.csv ก่อนส่ง"""
    if args.set == "val":
        folder = args.data_dir / "valid"
        listed = {r["id"]: r["sha256"] for r in json.loads((args.results / "train/split.json").read_text("utf-8"))["val"]}
        names = json.loads((args.data_dir / "sitegate.yaml").read_text("utf-8"))["names"]
        files = {p.stem: p for p in (folder / "images").iterdir() if p.suffix.lower() in IMAGE_EXT}
    else:
        manifest = args.hidden_dir / "manifest.csv"
        with open(manifest, newline="", encoding="utf-8-sig") as fh:
            rows = list(csv.DictReader(fh))
        listed = {r["id"]: r["sha256"].strip().lower() for r in rows}
        if len(listed) != len(rows):
            die("manifest.csv มี id ซ้ำ")
        if len(listed) != HIDDEN_COUNT and not args.smoke:
            die(f"manifest.csv มี {len(listed)} รายการ แต่โจทย์กำหนด {HIDDEN_COUNT}")
        files = {}
        for p in args.hidden_dir.rglob("*"):
            if p.suffix.lower() in IMAGE_EXT:
                files[p.name if p.name in listed else p.stem] = p
        copy = args.results / "quality" / "manifest.csv"
        copy.parent.mkdir(parents=True, exist_ok=True)
        if not copy.exists():
            shutil.copyfile(manifest, copy)
    items = []
    for item_id, digest in listed.items():
        path = files.get(item_id)
        if path is None or sha256_file(path) != digest:
            die(f"ภาพ {item_id} {'ไม่พบ' if path is None else 'sha256 ไม่ตรง'}")
        item = {"id": item_id, "path": path}
        if args.set == "val":
            item["truth"] = truth_from_label(folder / "labels" / f"{item_id}.txt", names)
        items.append(item)
    items.sort(key=lambda it: hashlib.sha256(f"{args.nonce}:{it['id']}".encode()).hexdigest())  # ORDER
    return items


def send(args, key: str, item: dict) -> dict:
    """ส่ง 1 คำขอ ไม่ลองซ้ำ · X-Request-Id และ X-Upstream บันทึกตามที่ NGINX ส่งมา"""
    path = item["path"]
    body = json.dumps({
        "item_id": item["id"], "filename": path.name,
        "mime": "image/png" if path.suffix.lower() == ".png" else "image/jpeg",
        "image_b64": base64.b64encode(path.read_bytes()).decode("ascii"),
    }).encode()
    row = {"tag": args.tag, "id": item["id"], "model": args.model, "request_id": None, "x_upstream": None,
           "t_send": None, "t_recv": None, "status": 0, "raw": {}, "answer": None}
    if "truth" in item:
        row["truth"] = item["truth"]
    row["error"] = None
    served = None
    conn = http.client.HTTPConnection(args.host, args.port, timeout=TIMEOUT_S)
    row["t_send"] = utc_now()
    try:
        conn.request("POST", "/v1/detect", body, {
            "Authorization": f"Bearer {key}", "Content-Type": "application/json", "X-Item-Id": item["id"], "X-Attempt": "1"})
        res = conn.getresponse()
        row["request_id"], row["x_upstream"] = res.getheader("X-Request-Id"), res.getheader("X-Upstream")
        data = res.read()
        row["t_recv"], row["status"] = utc_now(), res.status
        if res.status != 200:
            row["error"] = f"HTTP {res.status}"
        else:
            reply = json.loads(data)
            served = reply.get("model")
            row["raw"] = reply["raw"]
            if is_valid_answer(reply["answer"]):
                row["answer"] = reply["answer"]
            else:
                row["error"] = "answer ผิด schema"
    except (OSError, http.client.HTTPException) as exc:
        row["t_recv"], row["status"] = row["t_recv"] or utc_now(), 0
        row["error"] = f"{type(exc).__name__}: {exc}"
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        row["error"] = f"แปลงคำตอบไม่ได้: {type(exc).__name__}"
    finally:
        conn.close()
    return {"row": row, "served": served}


def main() -> int:
    home = Path.home() / "hw"
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--set", choices=("val", "hidden"), required=True)
    ap.add_argument("--model", choices=("baseline", "trained"), required=True)
    ap.add_argument("--nonce", default=os.environ.get("NONCE", ""))
    ap.add_argument("--tag", default=os.environ.get("STUDENT_TAG", "hw-40a-jfk4by"))
    ap.add_argument("--data-dir", type=Path, default=home / "data")
    ap.add_argument("--results", type=Path, default=home / "results")
    ap.add_argument("--hidden-dir", type=Path, default=home / "hidden_eval")
    ap.add_argument("--base-url", default="http://127.0.0.1:8080")
    ap.add_argument("--smoke", action="store_true", help="ซ้อม: ไม่บังคับจำนวนรายการและพอร์ต 8080")
    args = ap.parse_args()

    url = urlsplit(args.base_url)
    args.host, args.port = url.hostname, url.port
    if args.host != "127.0.0.1" or (args.port != 8080 and not args.smoke):
        die("ต้องส่งเข้า http://127.0.0.1:8080 (NGINX) เท่านั้น ห้ามเรียก upstream ตรงหรือส่งออกนอกเครื่อง")
    if len(args.nonce) != 12 or not args.tag.endswith("-" + args.nonce[:6]):
        die("NONCE ไม่ตรงกับป้ายเครื่อง")
    key = os.environ.get("AI_API_KEY", "")
    if not key:
        die("ไม่พบ AI_API_KEY ใน environment")

    if args.set == "val":
        out = args.results / "train" / "val_predictions.jsonl"
    else:
        out = args.results / "quality" / ("predictions.jsonl" if args.model == "trained" else "baseline_predictions.jsonl")
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists() and any(r["model"] == args.model for r in load_jsonl(out)):
        die(f"{out} มีผลของ {args.model} แล้ว · กติกาห้ามส่งซ้ำ")

    items = load_items(args)
    lock, served, rows = threading.Lock(), Counter(), []
    with open(out, "a", encoding="utf-8") as fh, ThreadPoolExecutor(CONCURRENCY) as pool:
        def work(item: dict) -> None:
            result = send(args, key, item)
            with lock:  # เขียนทันทีที่ได้คำตอบ dashboard จึงเห็นความคืบหน้า
                fh.write(json.dumps(result["row"], ensure_ascii=False) + "\n")
                fh.flush()
                rows.append(result["row"])
                if result["row"]["error"] is None:
                    served[result["served"]] += 1

        list(pool.map(work, items))

    # พอร์ต 81xx = GPU 0 · 82xx = GPU 1 (ถ้า NGINX ลองหลายตัว ใช้ตัวสุดท้ายที่ตอบ)
    gpu = {"81": "GPU 0", "82": "GPU 1"}
    groups = Counter(gpu.get((r["x_upstream"] or "").rsplit(":", 1)[-1][:2], "ไม่ทราบ") for r in rows)
    print(f"[run_eval] {out}: {len(rows)} รายการ · error {sum(r['error'] is not None for r in rows)} · {dict(groups)}")
    if args.set == "val":
        m = compute_metrics([(r["truth"], r["answer"]) for r in rows])
        print(f"[run_eval] {args.model}: f1_no_hardhat {m['f1_no_hardhat']:.3f} · status_agreement {m['status_agreement']:.1f}"
              f" · บวกจริง {m['n_positive']} จาก {m['n']} ภาพ")

    problems = check_rows(rows)
    if set(served) - {args.model}:
        problems.append(f"server ตอบว่าใช้โมเดล {dict(served)} แต่สั่งวัด {args.model} · เปิด weights ผิดไฟล์")
    config = args.results / "train" / "train-config.json"
    if config.exists():
        cfg = json.loads(config.read_text("utf-8"))
        used = {(r["raw"].get("conf_threshold"), r["raw"].get("imgsz")) for r in rows if r["answer"] is not None}
        if used - {(cfg["conf_threshold"], cfg["imgsz"])}:
            problems.append(f"server ใช้ (conf_threshold, imgsz) = {used} ไม่ตรงกับ train-config.json")
    for p in problems[:20]:
        print(f"[ผิด] {p}", file=sys.stderr)
    return 3 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
