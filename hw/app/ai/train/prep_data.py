#!/usr/bin/env python3
"""SiteGate - ขั้น M1: เตรียม Dataset construction-site-safety รุ่น 28 (รันบนเครื่องที่เช่า ช่วง `setup`)

    export ROBOFLOW_API_KEY=...          # พิมพ์ใน shell ห้ามเขียนลงไฟล์ใน repository
    python prep_data.py                  # หรือ --zip <ไฟล์ zip รูปแบบ YOLO ที่ดาวน์โหลดไว้แล้ว>

สิ่งที่ได้
    <data-dir>/train/{images,labels} · <data-dir>/valid/{images,labels} · <data-dir>/sitegate.yaml
    <results>/train/data.yaml     สำเนา data.yaml ของ Dataset ไม่แก้แม้ 1 ไบต์
    <results>/train/split.json    {"train": [{"id","sha256"}], "val": [...]}
    <results>/train/DATA-CARD.md

Test Set (82 ภาพ) ไม่ถูกแตกลงดิสก์ และ sitegate.yaml ไม่มี key `test`
ไฟล์ใน test/ ถูกอ่านจาก zip เพื่อคิด sha256 อย่างเดียว ใช้ยืนยันว่าไม่มีภาพของ Test Set ปนใน train / val (K6)
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "eval"))
from metrics import ANSWER_KEYS, STATUS_ORDER, status_of  # noqa: E402

DATASET = "roboflow-universe-projects/construction-site-safety"
VERSION = 28
EXPORT_FORMAT = "yolov11"
EXPECTED = {"train": 2605, "val": 114}  # ไฟล์โจทย์หัวข้อ 2
EXPECTED_IDS = {"NO-Hardhat": 2, "NO-Mask": 3, "NO-Safety Vest": 4, "Person": 5}
IMAGE_SIZE = (640, 640)
SPLITS = {"train": "train", "val": "valid"}  # ชื่อใน split.json -> ชื่อโฟลเดอร์ใน zip
IMAGE_EXT = {".jpg", ".jpeg", ".png"}
MEMBER = re.compile(r"(?:^|.*/)(train|valid|test)/(images|labels)/([^/\\]+)$")


def die(msg: str) -> None:
    raise SystemExit(f"[prep_data] {msg}")


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# ---------- ดาวน์โหลด ----------

def http_get(url: str, secret: str, timeout: int = 60):
    """เปิด URL โดยไม่ให้ key หลุดไปในข้อความผิดพลาด"""
    try:
        return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "python"}), timeout=timeout)
    except urllib.error.HTTPError as exc:
        body = exc.read(300).decode("utf-8", "replace").replace(secret, "***")
        die(f"Roboflow ตอบ HTTP {exc.code}: {body}")
    except urllib.error.URLError as exc:
        die(f"เชื่อมต่อไม่ได้: {str(exc.reason).replace(secret, '***')}")


def download_zip(dest: Path) -> None:
    key = os.environ.get("ROBOFLOW_API_KEY", "").strip()
    if not key:
        die("ไม่พบ ROBOFLOW_API_KEY ใน environment (หรือใช้ --zip กับไฟล์ที่ดาวน์โหลดไว้แล้ว)")
    api = f"https://api.roboflow.com/{DATASET}/{VERSION}/{EXPORT_FORMAT}?api_key={key}"
    link = None
    for _ in range(60):  # Roboflow อาจต้องสร้าง export ก่อน
        with http_get(api, key) as res:
            info = json.load(res)
        link = (info.get("export") or {}).get("link")
        if link:
            break
        print(f"[prep_data] รอ Roboflow สร้าง export ... {info.get('progress', '')}")
        time.sleep(5)
    if not link:
        die("Roboflow สร้าง export ไม่เสร็จภายใน 5 นาที")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".part")
    with http_get(link, key, timeout=300) as res, open(tmp, "wb") as out:
        shutil.copyfileobj(res, out, 1 << 20)
    os.replace(tmp, dest)
    print(f"[prep_data] ดาวน์โหลดแล้ว {dest} ({dest.stat().st_size / 1e6:.1f} MB)")


# ---------- แตกไฟล์ ----------

def extract(zip_path: Path, data_dir: Path) -> tuple[bytes, set[str]]:
    """แตกเฉพาะ train / valid · คืน (data.yaml ต้นฉบับ, sha256 ของภาพใน Test Set)"""
    data_yaml, test_hashes, written = None, set(), set()
    with zipfile.ZipFile(zip_path) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            if info.filename.rsplit("/", 1)[-1] == "data.yaml":
                data_yaml = zf.read(info)
                continue
            m = MEMBER.match(info.filename)
            if not m:
                continue
            split, kind, name = m.groups()
            if split == "test":
                if kind == "images":
                    test_hashes.add(hashlib.sha256(zf.read(info)).hexdigest())
                continue
            if name in {".", ".."} or Path(name).suffix.lower() not in (IMAGE_EXT if kind == "images" else {".txt"}):
                continue
            target = data_dir / split / kind / name
            if target in written:
                die(f"zip มีไฟล์ชื่อซ้ำ: {split}/{kind}/{name}")
            written.add(target)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(zf.read(info))
    if data_yaml is None:
        die("ไม่พบ data.yaml ใน zip")
    return data_yaml, test_hashes


def class_names(data_yaml: bytes) -> list[str]:
    import yaml

    names = yaml.safe_load(io.BytesIO(data_yaml)).get("names")
    names = [names[k] for k in sorted(names, key=int)] if isinstance(names, dict) else list(names or [])
    missing = [c for c in ANSWER_KEYS.values() if c not in names]
    if missing:
        die(f"data.yaml ไม่มีคลาส {missing} (พบ {names})")
    if len(names) != 10:
        die(f"data.yaml ต้องมี 10 คลาส แต่พบ {len(names)}: {names}")
    for name, expected in EXPECTED_IDS.items():
        if names.index(name) != expected:
            print(f"[prep_data] หมายเหตุ: {name} เป็นเลขคลาส {names.index(name)} (ตารางโจทย์ {expected}) -> ยึดชื่อคลาส")
    return names


# ---------- อ่านเฉลย ----------

def read_label(path: Path, nc: int) -> list[int]:
    """คืนเลขคลาสของทุกบรรทัด (กรอบหรือ polygon) · ไม่มีไฟล์ label = ภาพที่ไม่มีกรอบ"""
    if not path.exists():
        return []
    classes = []
    for i, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        parts = line.split()
        if not parts:
            continue
        try:
            cls, coords = int(parts[0]), [float(v) for v in parts[1:]]
        except ValueError:
            die(f"label ผิดรูปแบบ {path.name}:{i}")
        if not 0 <= cls < nc or len(coords) < 4 or any(not -0.001 <= v <= 1.001 for v in coords):
            die(f"label ผิดรูปแบบ {path.name}:{i}")
        classes.append(cls)
    return classes


def truth_from_classes(classes: list[int], names: list[str]) -> dict[str, int]:
    count = Counter(names[c] for c in classes)
    return {key: count[name] for key, name in ANSWER_KEYS.items()}


def truth_from_label(path: Path, names: list[str]) -> dict[str, int]:
    """เฉลยรูปแบบเดียวกับ `answer` ของ 1 ภาพ (train_yolo.py และ run_eval.py ใช้ฟังก์ชันนี้)"""
    return truth_from_classes(read_label(path, len(names)), names)


def scan_split(data_dir: Path, folder: str, names: list[str]) -> list[dict]:
    from PIL import Image

    images = sorted(p for p in (data_dir / folder / "images").glob("*") if p.suffix.lower() in IMAGE_EXT)
    rows, seen = [], set()
    for img in images:
        if img.stem in seen:
            die(f"{folder}: มีภาพ 2 ไฟล์ที่ id เดียวกัน {img.stem}")
        seen.add(img.stem)
        with Image.open(img) as im:
            size = im.size
        classes = read_label(data_dir / folder / "labels" / f"{img.stem}.txt", len(names))
        rows.append({"id": img.stem, "sha256": sha256_file(img), "size": size, "classes": classes,
                     "truth": truth_from_classes(classes, names)})
    return rows


# ---------- DATA-CARD ----------

def source_name(item_id: str) -> str:
    """ชื่อภาพต้นทางก่อน Roboflow ทำ augmentation (`<ชื่อเดิม>.rf.<hash>`)"""
    return item_id.split(".rf.")[0]


def data_card(tag: str, names: list[str], scans: dict[str, list[dict]], test_hashes: set[str], overlaps: dict) -> str:
    train, val = scans["train"], scans["val"]
    lines = [
        "# DATA-CARD · SiteGate", "",
        f"ป้ายเครื่อง `{tag}` · สร้างโดย `app/ai/train/prep_data.py` จากไฟล์จริงที่ดาวน์โหลด", "",
        "| เรื่อง | ค่า |", "|---|---|",
        f"| Dataset | [`construction-site-safety`](https://universe.roboflow.com/{DATASET}) รุ่น {VERSION} (Roboflow Universe) |",
        "| สัญญาอนุญาต | CC BY 4.0 |",
        f"| Training Set | **{len(train):,} ภาพ** (ใช้เทรนทั้งหมด) |",
        f"| Validation Set | **{len(val):,} ภาพ** (ใช้เลือก checkpoint และ `conf_threshold`) |",
        f"| Test Set | {len(test_hashes)} ภาพใน zip · ไม่ใช้ ไม่แตกลงดิสก์ (อ่านเพื่อคิด sha256 เท่านั้น) |",
        "| ขนาดภาพ | " + " · ".join(
            f"{w}×{h}: {n:,} ภาพ" for (w, h), n in Counter(r["size"] for r in train + val).most_common(5)) + " |",
        "", "## จำนวนกรอบและจำนวนภาพของแต่ละคลาส", "",
        "| เลขคลาส | ชื่อคลาส | ใช้ในโจทย์ | กรอบ train | ภาพ train | กรอบ val | ภาพ val |",
        "|---:|---|---|---:|---:|---:|---:|",
    ]
    used = {name: key for key, name in ANSWER_KEYS.items()}
    for i, name in enumerate(names):
        cells = []
        for rows in (train, val):
            cells += [sum(r["classes"].count(i) for r in rows), sum(i in r["classes"] for r in rows)]
        lines.append(f"| {i} | `{name}` | {used.get(name, '')} | " + " | ".join(f"{c:,}" for c in cells) + " |")
    totals = []
    for rows in (train, val):
        totals += [sum(len(r["classes"]) for r in rows), len(rows)]
    lines.append("| | **รวม** | | " + " | ".join(f"**{c:,}**" for c in totals) + " |")
    lines += ["", "ช่อง \"ภาพ\" ของแถวรวมคือจำนวนภาพทั้งหมดของ split (1 ภาพมีได้หลายคลาส จึงไม่เท่ากับผลบวกของคอลัมน์)", "",
              "## การกระจายระดับภาพ (คิดจากเฉลยด้วย R1–R4 และ G7)", "",
              "| เรื่อง | train | val |", "|---|---:|---:|"]

    def both(label: str, fn) -> str:
        return f"| {label} | " + " | ".join(f"{sum(map(fn, rows)):,} ({100 * sum(map(fn, rows)) / max(len(rows), 1):.1f}%)"
                                            for rows in (train, val)) + " |"

    lines.append(both("ภาพบวกจริง (`NO-Hardhat` ≥ 1)", lambda r: r["truth"]["NH"] >= 1))
    lines.append(both("ภาพที่ไม่มีกรอบเลย", lambda r: not r["classes"]))
    for status in STATUS_ORDER:
        lines.append(both(f"สถานะ `{status}`", lambda r, s=status: status_of(r["truth"]) == s))
    sources = {k: {source_name(r["id"]) for r in rows} for k, rows in scans.items()}
    lines += [
        "", "## การรั่วไหลระหว่างชุด", "",
        "| ตรวจ | จำนวน |", "|---|---:|",
        f"| ภาพ train ที่ sha256 ตรงกับ val | {overlaps['train_val']} |",
        f"| ภาพ train / val ที่ sha256 ตรงกับ Test Set | {overlaps['test']} |",
        "| ภาพ train / val ที่ sha256 ตรงกับชุดวัดผลลับ (`manifest.csv`) | "
        + (str(overlaps["hidden"]) if overlaps["hidden"] is not None else "ยังไม่ได้ตรวจ (ไม่ได้ระบุ `--manifest`)") + " |",
        f"| ชื่อภาพต้นทาง (ก่อน `.rf.`) ที่พบทั้งใน train และ val | {len(sources['train'] & sources['val'])} |",
        "", f"ภาพ train มาจากภาพต้นทาง {len(sources['train']):,} ชื่อ (Roboflow ทำ augmentation และ mosaic ไว้แล้ว) "
        "ส่วนภาพ val เป็นภาพเดี่ยว ลักษณะของ 2 ชุดจึงต่างกัน", "",
    ]
    return "\n".join(lines)


# ---------- main ----------

def main() -> int:
    home = Path.home() / "hw"
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--data-dir", type=Path, default=home / "data", help="ที่เก็บ Dataset (อยู่นอก results/)")
    ap.add_argument("--results", type=Path, default=home / "results")
    ap.add_argument("--zip", type=Path, help="ใช้ไฟล์ zip รูปแบบ YOLO ที่มีอยู่แล้ว ไม่ต้องใช้ API key")
    ap.add_argument("--manifest", type=Path, help="hidden_eval/manifest.csv ใช้เทียบ sha256 ว่าไม่มีรายการลับปน")
    ap.add_argument("--tag", default=os.environ.get("STUDENT_TAG", "hw-40a-jfk4by"))
    ap.add_argument("--smoke", action="store_true", help="ซ้อมกับข้อมูลชุดเล็ก: ไม่บังคับจำนวนและขนาดภาพ")
    args = ap.parse_args()

    data_dir, out = args.data_dir.resolve(), (args.results / "train").resolve()
    for folder in SPLITS.values():
        if (data_dir / folder).exists():
            die(f"{data_dir / folder} มีอยู่แล้ว · ใช้ --data-dir อื่น หรือย้ายของเดิมออกก่อน (กันข้อมูล 2 รอบปนกัน)")
    zip_path = args.zip
    if zip_path is None:
        zip_path = data_dir / "construction-site-safety-v28.zip"
        if not zip_path.exists():
            download_zip(zip_path)

    data_yaml, test_hashes = extract(zip_path, data_dir)
    names = class_names(data_yaml)
    scans = {key: scan_split(data_dir, folder, names) for key, folder in SPLITS.items()}

    for key, expected in EXPECTED.items():
        if len(scans[key]) != expected and not args.smoke:
            die(f"{key} มี {len(scans[key])} ภาพ แต่โจทย์กำหนด {expected}")
    odd = [r["id"] for rows in scans.values() for r in rows if r["size"] != IMAGE_SIZE]
    if odd:
        print(f"[prep_data] หมายเหตุ: มี {len(odd)} ภาพที่ไม่ใช่ 640x640 เช่น {odd[0]}")

    hashes = {key: {r["sha256"] for r in rows} for key, rows in scans.items()}
    ours = hashes["train"] | hashes["val"]
    hidden = None
    if args.manifest:
        with open(args.manifest, newline="", encoding="utf-8-sig") as fh:
            hidden = len(ours & {row["sha256"].strip().lower() for row in csv.DictReader(fh)})
    overlaps = {"train_val": len(hashes["train"] & hashes["val"]), "test": len(ours & test_hashes), "hidden": hidden}

    out.mkdir(parents=True, exist_ok=True)
    (out / "data.yaml").write_bytes(data_yaml)
    split = {key: [{"id": r["id"], "sha256": r["sha256"]} for r in rows] for key, rows in scans.items()}
    (out / "split.json").write_text(json.dumps(split, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (out / "DATA-CARD.md").write_text(data_card(args.tag, names, scans, test_hashes, overlaps), encoding="utf-8")
    # yaml สำหรับเทรน: พาธเต็ม และไม่มี `test` เพื่อไม่ให้ใช้ Test Set โดยไม่ตั้งใจ · JSON เป็น YAML ที่ถูกต้อง
    (data_dir / "sitegate.yaml").write_text(json.dumps(
        {"path": str(data_dir), "train": "train/images", "val": "valid/images", "nc": len(names),
         "names": names}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"[prep_data] train {len(scans['train'])} · val {len(scans['val'])} · "
          f"val บวกจริง {sum(r['truth']['NH'] >= 1 for r in scans['val'])} · sha256 ซ้ำ {overlaps}")
    print(f"[prep_data] เขียน {out}/{{data.yaml,split.json,DATA-CARD.md}} และ {data_dir}/sitegate.yaml")
    if overlaps["test"] or hidden:
        print("[prep_data] คำเตือน: มีภาพตรงกับ Test Set หรือชุดวัดผลลับ K6 จะ FAIL · อย่าเพิ่งเทรน ให้แจ้งผู้สอนก่อน",
              file=sys.stderr)
        return 3
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
