#!/usr/bin/env python3
"""SiteGate - ขั้น M2: Fine-tune YOLO11s 10 คลาส บน GPU 1 ใบ ไม่เกิน 60 นาที (รันบนเครื่องที่เช่า ช่วง `train`)

    pip install "ultralytics==8.4.254" matplotlib pyyaml pillow
    export NONCE=<nonce 12 ตัวของข้อนี้>
    python prep_data.py                       # ช่วง setup
    echo train > ~/hw/PHASE
    python train_yolo.py                      # ใช้ GPU 0
    echo eval > ~/hw/PHASE                    # เปลี่ยนช่วงทันทีที่สคริปต์จบ

ไฟล์ที่เขียนลง <results>/train/
    train-log.csv     1 บรรทัดต่อ 1 optimizer step    tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb
    val-log.csv       1 บรรทัดต่อ 1 epoch             tag,ts_utc,epoch,step,val_loss,val_metric (mAP50)
    weights/baseline.pt   checkpoint เมื่อจบ epoch ที่ 3 ของการเทรนครั้งเดียวกัน (นับ epoch แรกเป็น 1)
    weights/best.pt       checkpoint ที่ fitness บน validation สูงสุด
    threshold-sweep.csv   ตัวชี้วัดของ best.pt บน validation ที่ conf_threshold 0.10-0.90
    train-config.json · model-card.json · curves.png

กติกาที่สคริปต์บังคับเอง
  - SEED มาจาก nonce เท่านั้น · ป้ายเครื่องต้องตรงกับ nonce
  - ภาพทุกไฟล์ต้องมี sha256 ตรงกับ split.json และ yaml ต้องไม่มี `test`
  - โมเดลตั้งต้นต้องเป็น yolo11s.pt ที่เทรนด้วย COCO (80 คลาส)
  - งบเวลานับจากเวลาที่เขียน `train` ลงไฟล์ PHASE เพราะ K5 นับทั้งช่วง ไม่ใช่เฉพาะตอนเทรน
    ถ้าเครื่องช้ากว่าที่คาด จะลดจำนวน epoch ให้ learning rate ลดจนจบตามแผนใหม่ (ไม่ใช้ `time=` ของ Ultralytics)

ถ้าเทรนจบแล้วแต่ขั้นสรุปล้ม ให้รัน `python train_yolo.py --finalize-only` (ไม่เทรนใหม่)
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import random
import re
import shutil
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "eval")]
from metrics import RAW_MIN_CONF, pick_threshold, sweep_thresholds  # noqa: E402
from prep_data import EXPECTED, IMAGE_EXT, SPLITS, sha256_file, truth_from_label  # noqa: E402

BASE_MODEL = "yolo11s.pt"
BASELINE_EPOCH = 3
MIN_EPOCHS = 10
# ค่า inference ที่ใช้เลือก conf_threshold · serve.py ต้องใช้ค่าเดียวกัน (อ่านจาก train-config.json)
NMS_IOU = 0.5
MAX_DET = 300

TRAIN_COLS = ("tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb")
VAL_COLS = ("tag", "ts_utc", "epoch", "step", "val_loss", "val_metric")


def die(msg: str) -> None:
    raise SystemExit(f"[train_yolo] {msg}")


def say(msg: str) -> None:
    print(f"[train_yolo] {msg}", flush=True)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def write_json(path: Path, data: dict) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def seed_from_nonce(nonce: str, tag: str) -> int:
    if not re.fullmatch(r"[a-z0-9]{12}", nonce):
        die("NONCE ต้องเป็น a-z 0-9 ยาว 12 ตัว (export NONCE=... หรือ --nonce)")
    if not tag.endswith("-" + nonce[:6]):
        die(f"ป้ายเครื่อง {tag} ไม่ตรงกับ 6 ตัวแรกของ nonce ({nonce[:6]}) · ตรวจว่าใช้ nonce ของข้อแทร็ก A")
    return int(hashlib.sha256(nonce.encode()).hexdigest()[:8], 16)


# ---------- ตรวจก่อนเทรน ----------

def check_dataset(args: argparse.Namespace, out: Path) -> dict[str, list[Path]]:
    """ภาพในโฟลเดอร์ต้องตรงกับ split.json ทุกไฟล์ ทั้งจำนวน ชื่อ และ sha256"""
    split_file, yaml_file = out / "split.json", args.data_dir / "sitegate.yaml"
    for f in (split_file, yaml_file):
        if not f.exists():
            die(f"ไม่พบ {f} · รัน prep_data.py ก่อน")
    if "test" in json.loads(yaml_file.read_text(encoding="utf-8")):
        die(f"{yaml_file} มี key `test` · โจทย์ห้ามใช้ Test Set")
    split = json.loads(split_file.read_text(encoding="utf-8"))
    images = {}
    for key, folder in SPLITS.items():
        files = {p.stem: p for p in (args.data_dir / folder / "images").glob("*") if p.suffix.lower() in IMAGE_EXT}
        listed = {r["id"]: r["sha256"] for r in split[key]}
        if files.keys() != listed.keys():
            die(f"{folder}/images ไม่ตรงกับ split.json ({len(files)} ไฟล์ / {len(listed)} รายการ)")
        if len(files) != EXPECTED[key] and not args.smoke:
            die(f"{key} มี {len(files)} ภาพ แต่โจทย์กำหนด {EXPECTED[key]}")
        changed = [i for i, p in files.items() if sha256_file(p) != listed[i]]
        if changed:
            die(f"{folder}: sha256 ไม่ตรง split.json {len(changed)} ภาพ เช่น {changed[0]}")
        images[key] = [files[i] for i in sorted(files)]
    return images


def phase_start(args: argparse.Namespace) -> float:
    """เวลาเริ่มช่วง `train` = เวลาที่เขียนไฟล์ PHASE ล่าสุด"""
    now = time.time()
    if args.smoke:
        return now
    if not args.phase_file.exists() or args.phase_file.read_text(encoding="utf-8").strip() != "train":
        die(f"{args.phase_file} ต้องเป็น `train` ก่อนเริ่ม (echo train > {args.phase_file}) ไม่อย่างนั้น K5 จะ FAIL")
    return min(args.phase_file.stat().st_mtime, now)


def setup_ultralytics(args: argparse.Namespace):
    try:
        import matplotlib  # noqa: F401  ตรวจก่อนเทรน ไม่ใช่ไปล้มตอนวาดกราฟหลังเทรนเสร็จ
        import torch
        import ultralytics
    except ImportError as exc:
        die(f"import ไม่ได้: {exc} · ดูคำสั่งติดตั้งบนหัวไฟล์ (cv2 ล้มให้ apt install libgl1 libglib2.0-0)")
    if args.device != "cpu" and not torch.cuda.is_available():
        die("torch มองไม่เห็น GPU · ใช้ image pytorch/pytorch:<รุ่น>-cuda12.x-cudnn9-runtime")
    # ปิดการส่งสถิติและ logger ภายนอกทั้งหมด
    off = ("sync", "hub", "clearml", "comet", "dvc", "mlflow", "neptune", "raytune", "tensorboard", "wandb")
    ultralytics.settings.update({k: False for k in off if k in ultralytics.settings})
    return torch, ultralytics


# ---------- เทรน ----------

def loss_sum(items) -> float:
    """loss_items เป็น dict ใน Ultralytics รุ่นใหม่ และเป็น tensor ในรุ่นเก่า · คืนผลรวม box + cls + dfl"""
    if isinstance(items, dict):
        return float(sum(float(v) for v in items.values()))
    return float(items.sum())


class RunLogger:
    """เขียน log ระหว่างเทรน เก็บ baseline.pt และคุมงบเวลา ผ่าน callback ของ Ultralytics"""

    def __init__(self, args, tag: str, out: Path, deadline: float, state_file: Path, torch):
        self.tag, self.out, self.deadline, self.state_file, self.torch = tag, out, deadline, state_file, torch
        self.planned = args.epochs
        self.step = 0
        self.stepped = False
        self.pending: list[float] = []  # loss ของ batch ที่สะสม gradient อยู่
        self.epoch_open = False
        self.epoch_seconds: list[float] = []
        self.epoch_started = 0.0
        self.state: dict = {"best_epoch": None, "epochs_done": 0, "stop_reason": "ครบจำนวน epoch"}
        self.files = {}
        for name, cols in (("train-log.csv", TRAIN_COLS), ("val-log.csv", VAL_COLS)):
            fh = open(out / name, "w", newline="", encoding="utf-8")
            csv.writer(fh, lineterminator="\n").writerow(cols)
            fh.flush()
            self.files[name] = fh

    def write(self, name: str, *values) -> None:
        fh = self.files[name]
        csv.writer(fh, lineterminator="\n").writerow((self.tag, utc_now(), *values))
        fh.flush()  # dashboard และ recorder อ่านไฟล์นี้ขณะเทรน

    def gpu_mem_mb(self) -> int:
        if not self.torch.cuda.is_available():
            return 0
        free, total = self.torch.cuda.mem_get_info()
        return round((total - free) / 2**20)  # หน่วยความจำที่ใช้ทั้งใบ เทียบกับ nvidia-smi ใน heartbeat ได้

    # --- callbacks ---
    def on_train_epoch_start(self, trainer) -> None:
        self.pending.clear()
        self.stepped = False
        self.epoch_open = True
        self.epoch_started = time.time()

    def on_train_batch_end(self, trainer) -> None:
        self.pending.append(loss_sum(trainer.loss_items))
        if not self.stepped:
            return
        self.stepped = False
        self.step += 1
        loss = sum(self.pending) / len(self.pending)
        self.pending.clear()
        self.write("train-log.csv", self.step, trainer.epoch + 1, f"{loss:.5f}",
                   f"{trainer.optimizer.param_groups[0]['lr']:.8f}", self.gpu_mem_mb())

    def on_model_save(self, trainer) -> None:
        # ถูกเรียกหลัง Ultralytics เขียน last.pt / best.pt ของ epoch นี้แล้ว
        epoch = trainer.epoch + 1
        if trainer.best_fitness == trainer.fitness:
            self.state["best_epoch"] = epoch
        if epoch == BASELINE_EPOCH:
            save_weights(Path(trainer.last), self.out / "weights" / "baseline.pt")
            say(f"บันทึก baseline.pt จาก epoch ที่ {epoch}")

    def on_fit_epoch_end(self, trainer) -> None:
        if not self.epoch_open:  # Ultralytics เรียกซ้ำอีกครั้งตอนวัด best.pt หลังเทรนจบ ไม่ใช่ epoch ใหม่
            return
        self.epoch_open = False
        epoch, metrics = trainer.epoch + 1, trainer.metrics
        val_loss = sum(float(v) for k, v in metrics.items() if k.startswith("val/") and k.endswith("_loss"))
        self.write("val-log.csv", epoch, self.step, f"{val_loss:.5f}", f"{float(metrics['metrics/mAP50(B)']):.5f}")
        self.epoch_seconds.append(time.time() - self.epoch_started)
        self.state.update(epochs_done=epoch, batch_size=int(trainer.batch_size), steps=self.step,
                          learning_rate=float(trainer.args.lr0), optimizer=type(trainer.optimizer).__name__)
        self.keep_budget(trainer, epoch)
        write_json(self.state_file, self.state)

    def keep_budget(self, trainer, epoch: int) -> None:
        if epoch >= trainer.epochs or trainer.stop:
            if epoch < trainer.epochs:
                self.state["stop_reason"] = "early stopping"
            return
        recent = self.epoch_seconds[1:][-5:] or self.epoch_seconds  # epoch แรกช้าผิดปกติเพราะอ่านไฟล์และอุ่นเครื่อง
        per_epoch = sum(recent) / len(recent)
        fits = epoch + int((self.deadline - time.time()) / (per_epoch * 1.03))
        if fits <= epoch:
            trainer.stop = True
            self.state["stop_reason"] = "หมดงบเวลา"
            say(f"หยุดหลัง epoch {epoch}: เวลาไม่พออีก 1 epoch")
        elif epoch >= BASELINE_EPOCH and fits < trainer.epochs and epoch < trainer.epochs - trainer.args.close_mosaic - 1:
            # วิธีเดียวกับโหมด time= ของ Ultralytics: ตั้งจำนวน epoch ใหม่แล้วสร้าง scheduler ใหม่ที่ตำแหน่งเดิม
            new = max(fits, epoch + 1)
            self.state["stop_reason"] = "ครบจำนวน epoch ที่ลดลงให้พอดีงบเวลา"
            say(f"epoch ละ {per_epoch:.1f} วินาที: ลดจาก {trainer.epochs} เหลือ {new} epoch ให้จบในงบเวลา")
            trainer.epochs = trainer.args.epochs = new
            trainer._setup_scheduler()
            trainer.scheduler.last_epoch = trainer.epoch

    def close(self) -> None:
        for fh in self.files.values():
            fh.close()


def save_weights(src: Path, dst: Path) -> None:
    """คัดลอกแล้วตัด optimizer ออก (เหลือ EMA weights) · เขียนชื่อจริงเมื่อไฟล์สมบูรณ์แล้วเท่านั้น"""
    from ultralytics.utils.torch_utils import strip_optimizer

    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_name(f".{dst.stem}.tmp.pt")
    shutil.copyfile(src, tmp)
    strip_optimizer(tmp)
    os.replace(tmp, dst)


def train(args, tag: str, seed: int, out: Path, runs: Path, deadline: float, torch) -> None:
    import numpy as np
    from ultralytics import YOLO
    from ultralytics.models.yolo.detect import DetectionTrainer

    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)

    model = YOLO(BASE_MODEL)
    if len(model.names) != 80:
        die(f"{BASE_MODEL} มี {len(model.names)} คลาส ไม่ใช่โมเดล COCO 80 คลาส · ห้ามใช้ best.pt ของบทเรียนเป็นตัวตั้งต้น")
    log = RunLogger(args, tag, out, deadline, runs / "state.json", torch)
    log.state.update(epochs_planned=args.epochs, imgsz=args.imgsz, seed=seed,
                     base_model_sha256=sha256_file(Path(model.ckpt_path)))

    class SiteGateTrainer(DetectionTrainer):
        def optimizer_step(self):
            super().optimizer_step()
            log.stepped = True

    for event in ("on_train_epoch_start", "on_train_batch_end", "on_model_save", "on_fit_epoch_end"):
        model.add_callback(event, getattr(log, event))

    started = time.time()
    try:
        model.train(
            trainer=SiteGateTrainer, data=str(args.data_dir / "sitegate.yaml"),
            epochs=args.epochs, patience=args.patience, batch=args.batch, imgsz=args.imgsz,
            device=args.device, workers=args.workers, cache=args.cache, seed=seed, deterministic=True, amp=True,
            # ระบุ optimizer เอง เพราะ `auto` เปลี่ยนตัวเลือกตามรุ่นและจำนวน iteration แล้วไม่สนใจ lr0
            optimizer="AdamW", lr0=args.lr0, lrf=0.01, momentum=0.9, warmup_bias_lr=0.0,
            close_mosaic=args.close_mosaic, mosaic=args.mosaic,
            project=str(runs), name="yolo11s", exist_ok=True, plots=False, val=True, save=True,
        )
    finally:
        log.close()
    log.state["train_seconds"] = round(time.time() - started, 1)
    log.state["run_best"] = str(model.trainer.best)
    write_json(runs / "state.json", log.state)
    save_weights(Path(model.trainer.best), out / "weights" / "best.pt")


# ---------- หลังเทรน ----------

def predict_boxes(weights: Path, images: list[Path], imgsz: int, device: str) -> list[list[dict]]:
    """กรอบของแต่ละภาพตาม schema ของ raw.boxes (conf ปัด 4 ตำแหน่ง ทุกกรอบที่ conf >= 0.10)"""
    from ultralytics import YOLO

    model = YOLO(str(weights))
    result = []
    for img in images:
        r = model.predict(str(img), imgsz=imgsz, conf=RAW_MIN_CONF - 0.001, iou=NMS_IOU, max_det=MAX_DET,
                          device=device, verbose=False)[0]
        boxes = []
        for xyxy, conf, cls in zip(r.boxes.xyxy.tolist(), r.boxes.conf.tolist(), r.boxes.cls.tolist()):
            if round(conf, 4) >= RAW_MIN_CONF:
                boxes.append({"cls": r.names[int(cls)], "conf": round(conf, 4), "xyxy": [round(v, 1) for v in xyxy]})
        result.append(boxes)
    return result


def read_csv(path: Path) -> list[dict]:
    with open(path, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def draw_curves(out: Path, tag: str, best_epoch: int, sweep: list[dict], threshold: float) -> None:
    """3 กราฟแยกแกน: loss · mAP50 · F1 ตาม conf_threshold (ข้อความอังกฤษ เพราะเครื่องเช่าไม่มีฟอนต์ไทย)"""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.ticker import MaxNLocator

    ink, muted, grid, blue, orange = "#191919", "#666666", "#e6e6e6", "#257de0", "#f47230"
    train_rows, val_rows = read_csv(out / "train-log.csv"), read_csv(out / "val-log.csv")
    by_epoch: dict[int, list[float]] = {}
    for r in train_rows:
        by_epoch.setdefault(int(r["epoch"]), []).append(float(r["train_loss"]))
    epochs = [int(r["epoch"]) for r in val_rows]
    train_loss = [sum(by_epoch[e]) / len(by_epoch[e]) if e in by_epoch else math.nan for e in epochs]
    val_loss = [float(r["val_loss"]) for r in val_rows]
    map50 = [float(r["val_metric"]) for r in val_rows]

    plt.rcParams.update({"font.size": 10, "text.color": ink, "axes.labelcolor": muted, "xtick.color": muted,
                         "ytick.color": muted, "axes.edgecolor": grid, "axes.titlesize": 11})
    fig, axes = plt.subplots(1, 3, figsize=(16, 4.8), dpi=120, facecolor="white")
    line = {"linewidth": 2, "solid_capstyle": "round", "solid_joinstyle": "round"}
    dot = {"markersize": 9, "markeredgecolor": "white", "markeredgewidth": 2, "linestyle": "none"}
    ref = {"color": muted, "linewidth": 1.5, "linestyle": (0, (6, 4)), "zorder": 1}

    ax = axes[0]
    ax.plot(epochs, train_loss, color=blue, label="Train loss (mean per epoch)", **line)
    ax.plot(epochs, val_loss, color=orange, label="Validation loss", **line)
    ax.set_title("Loss (box + cls + dfl)", loc="left", color=ink)
    ax.set_xlabel("Epoch")
    ax.legend(frameon=False, loc="upper right")

    ax = axes[1]
    ax.plot(epochs, map50, color=blue, **line)
    ax.set_title("Validation mAP50", loc="left", color=ink)
    ax.set_xlabel("Epoch")
    ax.set_ylim(0, 1.04)
    marks = [(best_epoch, "best.pt", -70), (BASELINE_EPOCH, "baseline.pt", -20)]
    for e, name, dy in marks:
        if e in epochs:
            y = map50[epochs.index(e)]
            right = e > (epochs[0] + epochs[-1]) / 2
            ax.plot([e], [y], marker="o", color=blue, **dot)
            ax.annotate(f"{name} · epoch {e} · {y:.3f}", (e, y), textcoords="offset points",
                        xytext=(-8 if right else 8, dy), ha="right" if right else "left", color=ink)

    ax = axes[2]
    xs, ys = [r["conf_threshold"] for r in sweep], [r["f1_no_hardhat"] for r in sweep]
    chosen = ys[xs.index(threshold)]
    ax.axvline(threshold, **ref)
    ax.plot(xs, ys, color=blue, **line)
    ax.plot([threshold], [chosen], marker="o", color=blue, **dot)
    right = threshold > 0.5
    ax.annotate(f"chosen {threshold:.2f} · F1 {chosen:.3f}", (threshold, 0.04), textcoords="offset points",
                xytext=(-8 if right else 8, 0), ha="right" if right else "left", color=ink)
    ax.set_title("best.pt: image-level F1 (NO-Hardhat) on validation", loc="left", color=ink)
    ax.set_xlabel("conf_threshold")
    ax.set_ylim(0, 1.04)

    for ax in axes[:2]:
        ax.xaxis.set_major_locator(MaxNLocator(integer=True))
    for ax in axes:
        ax.grid(axis="y", color=grid, linewidth=1)
        ax.set_axisbelow(True)
        ax.spines[["top", "right", "left"]].set_visible(False)
        ax.tick_params(length=0)
    fig.suptitle(f"SiteGate · YOLO11s fine-tune · {tag}", x=0.01, ha="left", color=ink, fontsize=13)
    fig.tight_layout()
    fig.savefig(out / "curves.png", facecolor="white")
    plt.close(fig)


def finalize(args, tag: str, seed: int, out: Path, runs: Path, val_images: list[Path], ultralytics_version: str) -> int:
    state = json.loads((runs / "state.json").read_text(encoding="utf-8"))
    if "train_seconds" not in state:
        die(f"{runs}/state.json บอกว่าการเทรนยังไม่จบ")
    if state["seed"] != seed:
        die("seed ใน state.json ไม่ตรงกับ nonce ที่ให้มา")
    weights = {name: out / "weights" / name for name in ("best.pt", "baseline.pt")}
    if not weights["best.pt"].exists():  # การเทรนจบแล้วแต่ล้มก่อนคัดลอก
        save_weights(Path(state["run_best"]), weights["best.pt"])
    if not weights["baseline.pt"].exists():
        die(f"ไม่มี baseline.pt (เทรนไม่ถึง epoch ที่ {BASELINE_EPOCH})")

    names = json.loads((args.data_dir / "sitegate.yaml").read_text(encoding="utf-8"))["names"]
    truths = [truth_from_label(args.data_dir / "valid" / "labels" / f"{p.stem}.txt", names) for p in val_images]
    say(f"เลือก conf_threshold ด้วย validation {len(val_images)} ภาพ")
    sweep = sweep_thresholds(list(zip(truths, predict_boxes(weights["best.pt"], val_images, state["imgsz"], args.device))))
    threshold = pick_threshold(sweep)
    with open(out / "threshold-sweep.csv", "w", newline="", encoding="utf-8") as fh:
        cols = ["tag", *sweep[0]]
        w = csv.DictWriter(fh, cols, lineterminator="\n")
        w.writeheader()
        w.writerows({"tag": tag, **r} for r in sweep)

    draw_curves(out, tag, state["best_epoch"], sweep, threshold)
    write_json(out / "train-config.json", {
        "tag": tag, "base_model": BASE_MODEL, "method": "finetune", "seed": seed,
        "epochs": state["epochs_done"], "batch_size": state["batch_size"], "learning_rate": state["learning_rate"],
        "image_size": state["imgsz"], "imgsz": state["imgsz"], "gpus": 1, "conf_threshold": threshold,
        "selected_checkpoint": "best.pt", "selected_epoch": state["best_epoch"],
        "baseline_checkpoint": "baseline.pt", "baseline_epoch": BASELINE_EPOCH,
        "nms_iou": NMS_IOU, "max_det": MAX_DET, "raw_min_conf": RAW_MIN_CONF,
        "epochs_planned": state["epochs_planned"], "stop_reason": state["stop_reason"],
        "optimizer": state["optimizer"], "optimizer_steps": state["steps"],
        "selection": "checkpoint = mAP fitness บน validation · conf_threshold = f1_no_hardhat บน validation",
        "base_model_sha256": state["base_model_sha256"], "ultralytics": ultralytics_version,
    })
    write_json(out / "model-card.json", {
        "tag": tag, "base_model": BASE_MODEL, "train_seconds": state["train_seconds"], "best_epoch": state["best_epoch"],
        "files": [{"name": n, "sha256": sha256_file(p), "bytes": p.stat().st_size} for n, p in weights.items()],
    })
    at = next(r for r in sweep if r["conf_threshold"] == threshold)
    say(f"best epoch {state['best_epoch']} / {state['epochs_done']} · conf_threshold {threshold:.2f} · "
        f"validation f1_no_hardhat {at['f1_no_hardhat']:.3f} (บวกจริง {at['n_positive']} จาก {at['n']} ภาพ) · "
        f"status_agreement {at['status_agreement']:.1f}")
    say("ตัวเลขนี้วัดบนภาพชุดเดียวกับที่ใช้เลือกค่า จึงมักสูงกว่าบนชุดวัดผลลับ")
    if state["epochs_done"] < MIN_EPOCHS and not args.smoke:
        say(f"ไม่ผ่านโจทย์: เทรนได้ {state['epochs_done']} epoch แต่ต้อง >= {MIN_EPOCHS}")
        return 4
    return 0


# ---------- main ----------

def parse_args() -> argparse.Namespace:
    home = Path.home() / "hw"
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--nonce", default=os.environ.get("NONCE", ""), help="ค่าเริ่มต้นอ่านจาก $NONCE")
    ap.add_argument("--tag", default=os.environ.get("STUDENT_TAG", "hw-40a-jfk4by"))
    ap.add_argument("--data-dir", type=Path, default=home / "data")
    ap.add_argument("--results", type=Path, default=home / "results")
    ap.add_argument("--runs-dir", type=Path, default=home / "runs", help="ไฟล์ชั่วคราวของ Ultralytics (นอก results/)")
    ap.add_argument("--phase-file", type=Path, default=home / "PHASE")
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--patience", type=int, default=40)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--lr0", type=float, default=0.000714, help="สูตร auto ของ Ultralytics: 0.002 x 5 / (4 + 10 คลาส)")
    ap.add_argument("--mosaic", type=float, default=1.0)
    ap.add_argument("--close-mosaic", type=int, default=15, help="ปิด mosaic กี่ epoch สุดท้าย (validation เป็นภาพเดี่ยว)")
    ap.add_argument("--workers", type=int, default=min(12, os.cpu_count() or 4))
    ap.add_argument("--cache", choices=("ram", "disk", "none"), default="ram")
    ap.add_argument("--device", default="0", help="GPU 1 ใบ เช่น 0 · cpu ใช้ซ้อมเท่านั้น")
    ap.add_argument("--max-minutes", type=float, default=52, help="งบทั้งช่วง train รวมขั้นสรุป (ไม่เกิน 57)")
    ap.add_argument("--reserve-minutes", type=float, default=4, help="เวลาที่กันไว้ให้ขั้นสรุปหลังเทรน")
    ap.add_argument("--overwrite", action="store_true", help="ยอมเขียนทับผลเทรนเดิม")
    ap.add_argument("--finalize-only", action="store_true", help="ทำเฉพาะขั้นหลังเทรนจาก weights ที่มีอยู่")
    ap.add_argument("--smoke", action="store_true", help="ซ้อมกับข้อมูลชุดเล็ก: ไม่ตรวจ PHASE จำนวนภาพ และจำนวน epoch")
    args = ap.parse_args()
    if not 0 < args.reserve_minutes < args.max_minutes <= 57:
        ap.error("ต้องเป็น 0 < reserve-minutes < max-minutes <= 57 (ช่วง train ต้องไม่เกิน 60 นาที)")
    if args.epochs < MIN_EPOCHS and not args.smoke:
        ap.error(f"โจทย์กำหนด epoch >= {MIN_EPOCHS}")
    if args.device == "cpu" and not args.smoke:
        ap.error("--device cpu ใช้ได้กับ --smoke เท่านั้น")
    if "," in args.device:
        ap.error("ใช้ GPU 1 ใบ (แทร็ก A)")
    args.cache = False if args.cache == "none" else args.cache
    args.data_dir, args.results, args.runs_dir = (p.resolve() for p in (args.data_dir, args.results, args.runs_dir))
    return args


def main() -> int:
    args = parse_args()
    seed = seed_from_nonce(args.nonce, args.tag)
    out = args.results / "train"
    started = phase_start(args)
    deadline = started + (args.max_minutes - args.reserve_minutes) * 60
    images = check_dataset(args, out)
    torch, ultralytics = setup_ultralytics(args)

    if not args.finalize_only:
        old = [n for n in ("train-log.csv", "val-log.csv", "weights/baseline.pt", "weights/best.pt") if (out / n).exists()]
        if old and not args.overwrite:
            die(f"มีผลเทรนเดิมใน {out}: {old} · ใช้ --overwrite ถ้าตั้งใจเทรนใหม่")
        for name in old + ["threshold-sweep.csv", "train-config.json", "model-card.json", "curves.png"]:
            (out / name).unlink(missing_ok=True)  # ไม่ให้ไฟล์ของรอบก่อนปนกับรอบนี้
        args.runs_dir.mkdir(parents=True, exist_ok=True)
        (args.runs_dir / "state.json").unlink(missing_ok=True)
        left = (deadline - time.time()) / 60
        if left <= 0:
            die("ช่วง train ใช้เวลาเกินงบแล้ว · ถ้าเริ่มช่วงใหม่จริง ให้เขียนไฟล์ PHASE ใหม่")
        say(f"tag {args.tag} · seed {seed} · train {len(images['train'])} · val {len(images['val'])} · "
            f"{args.epochs} epoch · เหลือเวลาเทรน {left:.1f} นาที")
        train(args, args.tag, seed, out, args.runs_dir, deadline, torch)

    code = finalize(args, args.tag, seed, out, args.runs_dir, images["val"], ultralytics.__version__)
    used = (time.time() - started) / 60
    say(f"ช่วง train ใช้ไป {used:.1f} นาที · เปลี่ยนช่วงทันที: echo eval > {args.phase_file}")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
