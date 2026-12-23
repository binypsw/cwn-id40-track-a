# COMPARE · Baseline เทียบโมเดลที่เทรน (แทร็ก A · SiteGate · `hw-40a-jfk4by`)

ตัวเลขทุกค่ามาจากไฟล์ใน `results/train/` โดยตรง (`val_predictions.jsonl`, `val-log.csv`, `train-config.json`, `model-card.json`) · คำนวณซ้ำด้วย `app/ai/eval/metrics.py`

## 1. ตัวชี้วัดบน validation (114 ภาพ)

| ตัวชี้วัด | Baseline (epoch 3) | โมเดลที่เทรน (epoch 96) |
|---|---:|---:|
| ภาพบวกจริง (`NO-Hardhat` ≥ 1) | 37 | 37 |
| TP | 11 | 34 |
| FP | 6 | 1 |
| FN | 26 | 3 |
| recall `NO-Hardhat` | 0.297 | 0.919 |
| precision `NO-Hardhat` | 0.647 | 0.971 |
| **f1 `NO-Hardhat`** | **0.407** | **0.944** |
| f1 ช่วงเชื่อมั่น 95% (bootstrap) | 0.226–0.571 | 0.882–0.987 |
| `status_agreement` (%) | 49.1 | 92.1 |

ผลต่าง f1 = **+0.537** (เกณฑ์ของโจทย์บนชุดวัดผลลับ ≥ +0.050) · ช่วงเชื่อมั่นของสองโมเดลไม่ทับกัน
ตัวเลขนี้วัดบน validation ของผู้สอบเอง (114 ภาพ แยกจาก train) · **ผลบนชุดวัดผลลับไม่ทราบ** เพราะไม่มีเฉลยในมือ ผู้สอนเป็นผู้วัด

เทรน 100 epoch ใช้เวลา 1,438.2 วินาที (≈ 24 นาที · ไม่เกิน 60 นาที) · `conf_threshold` = 0.24 (เลือกจาก f1 บน validation · `threshold-sweep.csv`) · checkpoint ที่ใช้ = epoch 96 (mAP fitness สูงสุดบน validation)

## 2. จำนวนภาพบวกจริงและความน่าเชื่อถือของตัวเลข

validation มีภาพบวกจริง 37 ภาพ (32.5% · `DATA-CARD.md`) น้อยกว่าสัดส่วนใน train (53.0%) จึงมีความไม่แน่นอนสูง ดูช่วงเชื่อมั่นด้านบน และไม่ควรอ่านค่าทศนิยมที่ 3 เป็นความต่างจริง

## 3. Overfitting หรือไม่ (อ้าง `train-log.csv` · `val-log.csv`)

`val_loss` ลดต่อเนื่องจาก 5.75 (epoch 1) → 4.61 (10) → 4.10 (20) → 3.40 (50) → 3.00 (96) → 3.00 (100) และ `val_metric` (mAP) เพิ่มจาก 0.445 → 0.648 → 0.728 → 0.817 → 0.851 (96) → 0.851 (100) · ไม่เห็นอาการ overfit ชัดเจน (val_loss ไม่กลับขึ้นมาเกินระดับต่ำสุดอย่างมีนัย) แต่ช่วง epoch 90–100 เส้นเริ่มแบนราบ และการวัดมีเพียง 114 ภาพ ผมจึงสรุปได้เพียงว่า "ไม่พบสัญญาณ" ไม่ใช่ "ไม่มี overfit"

## 4. ภาพ validation ที่โมเดลที่เทรนตอบผิด (นับจาก `val_predictions.jsonl`)

| ชนิด | จำนวน | id (ไฟล์ใน `split.json`) |
|---|---:|---|
| FP · ตอบ NO-Hardhat แต่เฉลยไม่มี | 1 | `Movie-on-10-31-22-at-10_08-AM_mov-13_jpg.rf.91dc3b79…` (ตอบ NH 1 เฉลย 0) |
| FN · เฉลยมี NO-Hardhat แต่ตอบ 0 | 3 | `681_jpg.rf.7a0a7ef7…` (เฉลย 1) · `ppe_0355_jpg.rf.508753d5…` (เฉลย 2) · `IMG_3103_mp4-8_jpg.rf.d54ebee3…` (เฉลย 1) |

ผมไม่ได้เปิดดูภาพทั้ง 4 จึงไม่ระบุสาเหตุเชิงภาพ ระบุได้เฉพาะว่า FN ทั้ง 3 ภาพมีเฉลย NO-Hardhat แต่โมเดลไม่ให้กรอบผ่าน `conf_threshold` 0.24

## 5. ภาพชุดวัดผลลับที่โมเดลที่เทรนน่าจะตอบผิด

**ไม่ระบุ** ไม่มีเฉลยของชุดลับ (`manifest.csv` มีแค่ `id, sha256`) และผู้สอบไม่เปิดดูภาพชุดลับให้เครื่องมือ AI ภายนอกอ่าน ตามข้อกำหนด NFR-07 (ภาพชุดลับห้ามออกนอกเครื่อง) · ข้อ M4b จึงไม่มีรายการ

## 6. ไฟล์ที่เกี่ยวข้อง

`val_predictions.jsonl` · `train-log.csv` · `val-log.csv` · `threshold-sweep.csv` · `train-config.json` · `model-card.json` · `curves.png` · `DATA-CARD.md` · `split.json` · `data.yaml` · `../quality/baseline_predictions.jsonl` · `../quality/predictions.jsonl`
