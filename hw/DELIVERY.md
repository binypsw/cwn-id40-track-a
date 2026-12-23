# DELIVERY · SiteGate แทร็ก A (รอบที่ 2) · เลขผู้สอบ 40 · `hw-40a-jfk4by`

รอบนี้ทำใหม่ทั้งหมดใน repo ใหม่ โดยรัน agent-team จริง ส่วนรอบแรกอยู่ที่ `cwn-id40-track-a-old` (เปลี่ยนชื่อ ไม่ใช่งานส่ง) เอกสารนี้ระบุสิ่งที่ทำและ **สิ่งที่ไม่สมบูรณ์** ตามจริง

## 1. ผลหลัก (จากเครื่องเช่า 2× RTX 3090 · instance 67519660 · ลบแล้ว)

| เรื่อง | ผล | ไฟล์ |
|---|---|---|
| คุณภาพ (validation 114 ภาพ · 37 ภาพเป็นบวก) | F1 `no_hardhat` baseline 0.407 → trained **0.944** (+0.537) · CI95 0.882–0.987 | `results/train/COMPARE.md` · `model-card.json` |
| Serving c1/c2/c3 | 16 / 64 / 256 ผู้ใช้พร้อมกัน error 0 ทุกระดับ · c3 ผ่านทั้งบันไดถึง 256 จึงเป็น **ขอบล่าง** ของความจุ | `results/serving/SERVING.md` · `summary.json` |
| Failover | 128 ผู้ใช้ หยุด GPU กลุ่ม 1 · error 0/0/0 · 35,942 คำขอ · ผ่าน | `results/serving/failover_timeline.json` |
| ตรวจ `request_id` | 509,065 คำขอ จับคู่ nginx log 1:1 | `results/serving/*` |
| e2e บน GPU (C1) | ทำ 2 รอบ รอบสุดท้ายใช้ GIF | `deploy/E2E.md` · `evidence/gif/gpu-e2e.gif` |
| ค่าเช่า | $0.699 ตาม `vast_billing.csv` | `results/cost.md` |

ผลบน **ชุดลับ (hidden set) ไม่ทราบ** ตัวเลขข้างบนเป็น validation ของเราเอง

## 2. agent-team: ทำจริงอะไร ล้มอะไร

แผน: `plan/PLAN.md` · `plan/blocks.json` · 14 บล็อก 2 ค่าย (Claude yolo1/yolo2 + Codex cyolo1) · รายงานจริง: `plan/REPORT.md` · `plan/gantt-actual.png` · log/ledger/state ของ run: `plan/agent-team/`

- B01–B08, B10–B14 ผ่าน (B12 e2e 50 TC, B13 bug-hunt, B14 รวมระบบ)
- **B09 (review โค้ดเว็บ) ไม่เคย APPROVED** ครบ max_rounds=2 ทุกรอบ ผู้ตรวจพบข้อบกพร่องจริง (CR-01…CR-09) แต่ B09 เขียนได้เฉพาะรายงาน แก้โค้ดของ B05 ไม่ได้ ผู้ตรวจจึงตัดสิน CHANGES ซ้ำ ๆ
- Codex (cyolo1) ชนโควตา ChatGPT ระหว่าง run ผู้สอบสั่งย้ายงานที่เหลือไปบัญชี yolo (B09 reviewer, B12, B14 เปลี่ยนเป็น Claude) → การตรวจไขว้ข้ามค่ายของ B09 และงาน B12/B14 หายไป
- **แก้มือ (ไม่ใช่ผลของ agent-team):** ผู้สอบอนุมัติให้ตัด B09 ออกจาก `depends_on` ของ B12 (B12 จึงรันโดยไม่รอ B09) ผมแก้ `graph.json`/`state.json` ของ run ด้วยสคริปต์ และเคยทำ `state.json` พังจากการใช้ `--set` กับ list ซึ่งต้องแก้กลับ (บันทึกใน `plan/run.log`) · timeout ต่อบล็อกถูกเพิ่มเป็น 2400 วินาทีด้วย `--set`
- **รอบแก้ (run แยก `trackA-fix-20261223`):** หลังผู้สอบเลือกให้แก้ข้อพบ B09 เราสั่ง F1 ใช้ patch กับ `dispatcher/index.js` `lib/api.js` และ F2 รัน e2e ซ้ำ พบว่า **B14 ได้ใช้ patch เหล่านั้นไปแล้ว** (ดู `test/FIX-B05.md`) F2 รัน e2e โหมดจำลองซ้ำ (`test/TEST-REPORT-AFTERFIX.md`): **49/50 เท่า TEST-REPORT.md** · TC-BOOT-1 ตกเพราะสำเนาที่รันไม่มี Git commit (ป้าย build-stamp ขึ้น `unknown`) ผ่านเมื่อรันจาก clone ที่มี commit (`test/evidence/b14/fresh-clone.log`) · ชุด 50 TC ไม่ครอบคลุม CR-01/02/04/08/09 โดยตรง หลักฐานของข้อเหล่านั้นคือ regression 10/10 ใน `FIX-B05.md` · โค้ดสองไฟล์ที่แก้ (`dispatcher/index.js`, `lib/api.js`) ถูกคัดลอกจากสำเนาของทีมมาลง repo นี้ sha256 ตรง `FIX-B05.md` · ร่าง `DELIVERY.md` ที่ B14 เขียนไม่ได้ใช้ เพราะเขียนโดยไม่รู้ผล GPU (ระบุว่า 'ยังไม่ได้เทรน')
- `BUGS-SECRET.md` เขียนหลัง Bug hunt (B14 บันทึกว่า B13 เห็นคำใบ้ของ R3 ก่อนรัน) ผล bug-hunt จึง **ไม่ blind เต็มรูป**
- โค้ดคัดลอกจากรอบแรก ไม่ได้มาจาก agent-team: `hw/app/dashboard/` (Live Dashboard/จับภาพ/backcheck) · ส่วนที่ผมเขียนเอง (ไม่ผ่าน agent-team): เช่า GPU, recorder, tunnel, GIF, ปิดงาน, `COMPARE.md` `SERVING.md` `E2E.md` `cost.md` `DELIVERY.md` · ดู `PROMPTS.md`

## 3. ความไม่ตรงกันระหว่างโค้ดที่วัดบน GPU กับโค้ดที่ส่ง

เว็บที่ใช้ตอนวัดบน GPU และอัด `gpu-e2e.gif` คือโค้ดก่อนแก้ CR-01/02/04/08/09 (build-stamp ใน GIF เป็นของ commit เก่า) **โค้ดเว็บใน repo ปัจจุบันถูกแก้หลังจากนั้น** (patch เดียวกับใน `test/CODE-REVIEW.md`) ผลวัดบน GPU (คุณภาพ ความจุ failover) ไม่ได้รันซ้ำกับโค้ดใหม่ เพราะเครื่องลบแล้ว ผลของ patch ตรวจแค่ regression test และ e2e โหมดจำลอง + ต่อ `serve.py` บน CPU (`test/evidence/b14/`)

## 4. ข้อจำกัดของหลักฐาน

- `gpu-failover.gif` จบเกือบพร้อมเวลาหยุด GPU กลุ่ม 1 ไม่เห็นการฟื้นตัว (ตั้งช่วงอัดผิด) หลักฐาน failover คือ `failover_timeline.json` และ log
- `gpu-load.gif` อัดตอน c3 N≈4–8 ไม่ใช่ช่วงโหลดสูง
- timelapse train ขาด ~4 นาทีแรก (เปิด dashboard ช้า) · eval มี 2 เฟรม (eval เร็ว)
- ข้อ M4b (รายการภาพชุดลับที่ตอบผิด) **ไม่ได้ทำ** ไม่เปิดดูภาพชุดลับ (NFR-07)
- c3 = 256 เป็นขอบล่าง ยังไม่ทราบจุดอิ่มตัว
- billing CSV มีเฉพาะแถว instance ของรอบนี้ (กรองจาก export ทั้งบัญชี)
- โทเคน GitHub (fine-grained) ต้องลบโดยผู้สอบหลัง push เสร็จ

## 5. วิธีดูผล

`README.md` (เปิดโหมดจำลอง 3 คำสั่ง) · `hw/docs/` (ความต้องการ ออกแบบ ข้อมูลทดสอบ) · `hw/test/` (Test Plan 50 TC, TEST-REPORT, BUG-HUNT, CODE-REVIEW) · `hw/results/` · branch `evidence-live` (heartbeat, timelapse, vast_*).
