#!/usr/bin/env python3
"""SiteGate - สูตรตัวชี้วัดของโจทย์ข้อ 7 (หัวข้อ 4-6) ใช้แค่ Python มาตรฐาน

ไฟล์นี้เป็นที่เดียวที่นิยาม "raw -> answer -> สถานะ -> ตัวชี้วัด" ฝั่ง AI
train_yolo.py และ run_eval.py เรียกใช้จากที่นี่ และ serve.py ควรใช้ ANSWER_KEYS / boxes_to_answer ด้วย
เพื่อให้ `answer` คำนวณซ้ำจาก `raw` ได้ตรงเสมอ (hw_checker K9)

ใช้จาก command line:
    python metrics.py results/train/val_predictions.jsonl            # ตารางตัวชี้วัดของทุก model ในไฟล์
    python metrics.py results/train/val_predictions.jsonl --json out.json
    python metrics.py --self-test

ชุดวัดผลลับไม่มีเฉลย (`truth`) สคริปต์นี้จึงปฏิเสธไฟล์ที่ไม่มี `truth` และไม่พยายามเดาคะแนน
"""
from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence

# ช่องของ answer -> ชื่อคลาสใน data.yaml (โจทย์หัวข้อ 2: ถ้าเลขคลาสต่างจากตาราง ให้ยึดชื่อคลาส)
ANSWER_KEYS: dict[str, str] = {
    "P": "Person",
    "NH": "NO-Hardhat",
    "NM": "NO-Mask",
    "NV": "NO-Safety Vest",
}
RAW_MIN_CONF = 0.10  # raw.boxes ต้องมีทุกกรอบที่ conf >= 0.10
THRESHOLD_MIN, THRESHOLD_MAX = 0.10, 0.90  # ช่วงของ conf_threshold ที่กติกากลางอนุญาต
STATUS_ORDER = ("INVALID", "ALERT", "WARN", "OK")  # G7


# ---------- raw -> answer -> สถานะ ----------

def boxes_to_answer(boxes: Iterable[Mapping[str, Any]], conf_threshold: float) -> dict[str, int]:
    """นับกรอบที่ conf >= conf_threshold ของ 4 คลาส · ใช้ conf ที่ปัด 4 ตำแหน่งแล้ว (ค่าเดียวกับใน raw)"""
    answer = dict.fromkeys(ANSWER_KEYS, 0)
    by_class = {name: key for key, name in ANSWER_KEYS.items()}
    for box in boxes:
        key = by_class.get(box["cls"])
        if key is not None and float(box["conf"]) >= conf_threshold:
            answer[key] += 1
    return {k: min(v, 999) for k, v in answer.items()}


def is_valid_answer(answer: Any) -> bool:
    """schema ของ answer: มีครบ 4 ช่อง ค่าเป็น integer 0-999"""
    return (
        isinstance(answer, Mapping)
        and set(answer) == set(ANSWER_KEYS)
        and all(type(v) is int and 0 <= v <= 999 for v in answer.values())
    )


def status_of(answer: Mapping[str, int]) -> str:
    """R1-R4 และ G7 · เทียบด้วยจำนวนเต็มเท่านั้น"""
    p, nh, nm, nv = (answer[k] for k in ("P", "NH", "NM", "NV"))
    if p == 0 or p >= 16:  # R4
        return "INVALID"
    if nh >= 1 or nm >= 2 or (nv >= 1 and nv * 100 > 50 * p):  # R1 R2 R3
        return "ALERT"
    if nm == 1 or nv >= 1:  # R2 R3
        return "WARN"
    return "OK"


# ---------- ตัวชี้วัด ----------

def round_ratio(num: int, den: int, digits: int) -> float:
    """num / den ปัดครึ่งขึ้นด้วยจำนวนเต็ม · ตัวหารเป็น 0 ให้ค่า 0"""
    if den == 0:
        return 0.0
    scale = 10**digits
    return ((2 * num * scale + den) // (2 * den)) / scale


def confusion(pairs: Sequence[tuple[Mapping[str, int], Mapping[str, int] | None]]) -> tuple[int, int, int, int]:
    """คืน (tp, fp, fn, จำนวนภาพที่สถานะตรง) จากคู่ (truth, answer) · answer = None คือทายลบ และสถานะไม่ตรง"""
    tp = fp = fn = agree = 0
    for truth, answer in pairs:
        actual = truth["NH"] >= 1
        predicted = answer is not None and answer["NH"] >= 1
        tp += actual and predicted
        fp += predicted and not actual
        fn += actual and not predicted
        agree += answer is not None and status_of(answer) == status_of(truth)
    return tp, fp, fn, agree


def compute_metrics(pairs: Sequence[tuple[Mapping[str, int], Mapping[str, int] | None]]) -> dict[str, Any]:
    """ตัวชี้วัด 4 ตัวของโจทย์หัวข้อ 6 พร้อมตัวเลขดิบที่ใช้คำนวณซ้ำได้"""
    tp, fp, fn, agree = confusion(pairs)
    n = len(pairs)
    return {
        "n": n,
        "n_positive": tp + fn,
        "n_null": sum(answer is None for _, answer in pairs),
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "n_status_agree": agree,
        "recall_no_hardhat": round_ratio(tp, tp + fn, 3),
        "precision_no_hardhat": round_ratio(tp, tp + fp, 3),
        "f1_no_hardhat": round_ratio(2 * tp, 2 * tp + fp + fn, 3),
        "status_agreement": round_ratio(agree * 100, n, 1),
    }


def bootstrap_f1_ci(
    pairs: Sequence[tuple[Mapping[str, int], Mapping[str, int] | None]], seed: int = 0, rounds: int = 2000
) -> tuple[float, float]:
    """ช่วง 95% ของ f1_no_hardhat จากการสุ่มภาพซ้ำ (bootstrap) · ใช้บอกใน COMPARE.md ว่าตัวเลขเชื่อถือได้แค่ไหน"""
    if not pairs:
        return 0.0, 0.0
    flags = [(t["NH"] >= 1, a is not None and a["NH"] >= 1) for t, a in pairs]
    rng = random.Random(seed)
    scores = []
    for _ in range(rounds):
        sample = rng.choices(flags, k=len(flags))
        tp = sum(a and p for a, p in sample)
        wrong = sum(a != p for a, p in sample)  # FP + FN
        scores.append(2 * tp / (2 * tp + wrong) if tp or wrong else 0.0)
    scores.sort()
    return round(scores[int(0.025 * rounds)], 3), round(scores[int(0.975 * rounds) - 1], 3)


# ---------- เลือก conf_threshold (ใช้ validation เท่านั้น) ----------

def sweep_thresholds(items: Sequence[tuple[Mapping[str, int], Sequence[Mapping[str, Any]]]]) -> list[dict[str, Any]]:
    """คำนวณตัวชี้วัดที่ conf_threshold = 0.10, 0.11, ..., 0.90 · items = [(truth, raw boxes), ...]"""
    rows = []
    for step in range(round(THRESHOLD_MIN * 100), round(THRESHOLD_MAX * 100) + 1):
        thr = step / 100
        rows.append({"conf_threshold": thr, **compute_metrics([(t, boxes_to_answer(b, thr)) for t, b in items])})
    return rows


def pick_threshold(rows: Sequence[Mapping[str, Any]], half_window: int = 3) -> float:
    """เลือกค่าที่ F1 เฉลี่ยในช่วง +-0.03 สูงสุด (กันการเลือกยอดแหลมที่เกิดจากภาพไม่กี่ภาพ)

    พิจารณาเฉพาะค่าที่มีเพื่อนบ้านครบ 2 ข้าง (0.13-0.87) เพราะที่ขอบมองไม่เห็นว่าเลยไปแล้ว F1 ตกหรือไม่
    เสมอกัน: ใช้ F1 ของค่านั้นเอง แล้ว status_agreement แล้วค่าที่อยู่กลางกลุ่มที่เสมอ
    """
    def f1(row: Mapping[str, Any]) -> float:
        den = 2 * row["tp"] + row["fp"] + row["fn"]
        return 2 * row["tp"] / den if den else 0.0

    scores = [f1(r) for r in rows]
    keys = {}
    for i in range(half_window, len(rows) - half_window):
        window = scores[i - half_window: i + half_window + 1]
        keys[i] = (round(sum(window) / len(window), 9), round(scores[i], 9), rows[i]["n_status_agree"])
    best = max(keys.values())
    tied = [i for i, k in keys.items() if k == best]
    return rows[tied[len(tied) // 2]]["conf_threshold"]


# ---------- อ่าน predictions.jsonl ----------

def load_jsonl(path: str | Path) -> list[dict[str, Any]]:
    with open(path, encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]


def check_rows(rows: Sequence[Mapping[str, Any]]) -> list[str]:
    """ตรวจแบบเดียวกับ K9: id ไม่ซ้ำต่อ model · answer ตรง schema · answer คำนวณซ้ำจาก raw ได้ตรง"""
    problems, seen, settings = [], set(), set()
    for i, row in enumerate(rows, 1):
        key = (row.get("model"), row.get("id"))
        if key in seen:
            problems.append(f"บรรทัด {i}: id ซ้ำ {key}")
        seen.add(key)
        answer = row.get("answer")
        if answer is None:
            if not row.get("error"):
                problems.append(f"บรรทัด {i}: answer เป็น null แต่ไม่มี error")
            continue
        if not is_valid_answer(answer):
            problems.append(f"บรรทัด {i}: answer ผิด schema: {answer!r}")
            continue
        raw = row.get("raw") or {}
        if "boxes" not in raw or "conf_threshold" not in raw:
            problems.append(f"บรรทัด {i}: raw ไม่มี boxes หรือ conf_threshold")
            continue
        settings.add((raw["conf_threshold"], raw.get("imgsz")))
        again = boxes_to_answer(raw["boxes"], raw["conf_threshold"])
        if again != dict(answer):
            problems.append(f"บรรทัด {i}: answer {dict(answer)} ไม่ตรงกับที่นับจาก raw {again}")
    if len(settings) > 1:
        problems.append(f"conf_threshold / imgsz มีมากกว่า 1 ค่า: {sorted(settings, key=str)}")
    return problems


def score_file(path: str | Path) -> dict[str, dict[str, Any]]:
    """คำนวณตัวชี้วัดแยกตาม model (baseline / trained) ของไฟล์ที่มี truth"""
    rows = load_jsonl(path)
    if not rows:
        raise ValueError(f"{path} ไม่มีข้อมูล")
    if any(not is_valid_answer(r.get("truth")) for r in rows):
        raise ValueError(f"{path} มีบรรทัดที่ไม่มี truth ที่ถูก schema (ชุดวัดผลลับไม่มีเฉลย คำนวณที่นี่ไม่ได้)")
    result = {}
    for model in sorted({r["model"] for r in rows}):
        pairs = [
            (r["truth"], r["answer"] if is_valid_answer(r.get("answer")) else None) for r in rows if r["model"] == model
        ]
        result[model] = {**compute_metrics(pairs), "f1_ci95_bootstrap": list(bootstrap_f1_ci(pairs))}
    return result


# ---------- self-test ----------

def self_test() -> None:
    def a(p: int, nh: int, nm: int, nv: int) -> dict[str, int]:
        return {"P": p, "NH": nh, "NM": nm, "NV": nv}

    # ตารางค่าขอบ (หัวข้อ 5) + ตัวอย่าง G7
    table = {
        (5, 0, 0, 0): "OK", (5, 1, 0, 0): "ALERT", (5, 2, 0, 0): "ALERT",
        (5, 0, 1, 0): "WARN", (5, 0, 2, 0): "ALERT", (5, 0, 3, 0): "ALERT",
        (4, 0, 0, 1): "WARN", (4, 0, 0, 2): "WARN", (4, 0, 0, 3): "ALERT",
        (0, 0, 0, 0): "INVALID", (1, 0, 0, 0): "OK", (2, 0, 0, 0): "OK",
        (15, 0, 0, 0): "OK", (16, 0, 0, 0): "INVALID", (17, 0, 0, 0): "INVALID",
        (16, 1, 0, 0): "INVALID", (5, 0, 1, 3): "ALERT",
    }
    for values, expected in table.items():
        assert status_of(a(*values)) == expected, (values, expected)

    # ตัวอย่างคำนวณด้วยมือ (หัวข้อ 6): 10 ภาพ บวกจริง 4 ทายบวก 5 ถูก 3
    pos, neg = a(5, 1, 0, 0), a(5, 0, 0, 0)
    pairs = [(pos, pos)] * 3 + [(pos, neg)] + [(neg, pos)] * 2 + [(neg, neg)] * 4
    m = compute_metrics(pairs)
    assert (m["tp"], m["fp"], m["fn"]) == (3, 2, 1), m
    assert (m["recall_no_hardhat"], m["precision_no_hardhat"], m["f1_no_hardhat"]) == (0.75, 0.6, 0.667), m
    assert m["status_agreement"] == 70.0, m

    # answer = null -> ทายลบ และสถานะไม่ตรง แม้เฉลยจะเป็นลบ · ตัวหารเป็น 0 -> 0
    m = compute_metrics([(pos, None), (neg, None)])
    assert (m["fn"], m["fp"], m["f1_no_hardhat"], m["status_agreement"], m["n_null"]) == (1, 0, 0.0, 0.0, 2), m
    assert compute_metrics([(neg, neg)])["f1_no_hardhat"] == 0.0
    assert compute_metrics([])["status_agreement"] == 0.0
    assert round_ratio(1, 16, 3) == 0.063 and round_ratio(2, 3, 3) == 0.667

    # conf เท่ากับ threshold พอดีต้องนับ · คลาสอื่นไม่นับ
    boxes = [
        {"cls": "Person", "conf": 0.25}, {"cls": "Person", "conf": 0.2499},
        {"cls": "NO-Hardhat", "conf": 0.9}, {"cls": "Hardhat", "conf": 0.9},
    ]
    assert boxes_to_answer(boxes, 0.25) == a(1, 1, 0, 0)
    assert not is_valid_answer({"P": True, "NH": 0, "NM": 0, "NV": 0}) and not is_valid_answer(a(1000, 0, 0, 0))

    # threshold: บวกจริงได้ conf 0.60 ลบจริงได้ conf 0.30 -> ต้องเลือกค่าที่อยู่ระหว่างกลาง
    items = [(pos, [{"cls": "NO-Hardhat", "conf": 0.6}]), (neg, [{"cls": "NO-Hardhat", "conf": 0.3}])] * 5
    rows = sweep_thresholds(items)
    assert len(rows) == 81 and rows[0]["conf_threshold"] == 0.10 and rows[-1]["conf_threshold"] == 0.90
    assert 0.31 <= pick_threshold(rows) <= 0.60
    # F1 เต็มเฉพาะ 0.86-0.90 -> ไม่เลือกค่าที่ขอบ 0.90
    items = [(pos, [{"cls": "NO-Hardhat", "conf": 0.95}]), (neg, [{"cls": "NO-Hardhat", "conf": 0.855}])] * 5
    assert pick_threshold(sweep_thresholds(items)) == 0.87
    print("metrics.py self-test: ผ่านทุกข้อ")


def main() -> int:
    ap = argparse.ArgumentParser(description="คำนวณตัวชี้วัดของ SiteGate จาก predictions ที่มี truth")
    ap.add_argument("predictions", nargs="?", help="เช่น results/train/val_predictions.jsonl")
    ap.add_argument("--json", help="บันทึกผลเป็น JSON ที่ไฟล์นี้")
    ap.add_argument("--self-test", action="store_true", help="ตรวจสูตรกับตัวอย่างและค่าขอบในไฟล์โจทย์")
    args = ap.parse_args()
    if args.self_test:
        self_test()
        return 0
    if not args.predictions:
        ap.error("ต้องระบุไฟล์ predictions หรือ --self-test")

    problems = check_rows(load_jsonl(args.predictions))
    for p in problems[:20]:
        print(f"[ผิด] {p}", file=sys.stderr)
    try:
        result = score_file(args.predictions)
    except ValueError as exc:
        print(f"[ผิด] {exc}", file=sys.stderr)
        return 2

    cols = ("n", "n_positive", "n_null", "tp", "fp", "fn", "recall_no_hardhat", "precision_no_hardhat",
            "f1_no_hardhat", "f1_ci95_bootstrap", "status_agreement")
    print("| ตัวชี้วัด | " + " | ".join(result) + " |")
    print("|---|" + "---|" * len(result))
    for c in cols:
        cells = []
        for m in result.values():
            v = m[c]
            if c == "f1_ci95_bootstrap":
                cells.append(f"{v[0]:.3f}-{v[1]:.3f}")
            elif c == "status_agreement":
                cells.append(f"{v:.1f}")
            else:
                cells.append(f"{v:.3f}" if isinstance(v, float) else str(v))
        print(f"| `{c}` | " + " | ".join(cells) + " |")
    if {"baseline", "trained"} <= set(result):
        diff = result["trained"]["f1_no_hardhat"] - result["baseline"]["f1_no_hardhat"]
        print(f"\ntrained - baseline (f1_no_hardhat) = {diff:+.3f}  (เกณฑ์บนชุดวัดผลลับ >= +0.050)")
    if args.json:
        Path(args.json).write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
