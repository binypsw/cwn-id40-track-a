# SiteGate · Bug hunt กับเว็บ `BUG_MODE=1` (D5)

ผู้สอบ 40 · แทร็ก A ข้อ 7 · `hw-40a-jfk4by` · B13 (yolo1 · Claude Code) · 2026-12-23 เวลาไทย

## 1. สรุป

**จับได้ 3 ข้อจาก 3** (R1, R2, R3) ด้วยชุด Playwright 50 ข้อของ D4 โดยไม่แก้เคสหรือโค้ด

ผลรวม: ผ่าน 43 · ไม่ผ่าน 7 จาก 50 (ใช้เวลา 5.6 นาที รันครั้งเดียว) ใน 7 ข้อนี้ 6 ข้อมาจากบั๊ก 3 ข้อ ส่วน TC-BOOT-1 ไม่ผ่านอยู่แล้วในรอบปกติ (D4, `BUG_MODE=0`) จึงไม่นับ

## 2. บั๊กที่จับได้

| # | กติกา | ค่าขอบที่ผิด | Test Case ที่จับได้ | ผลที่คาด | ผลจริง |
|---|---|---|---|---|---|
| 1 | R1 หมวกนิรภัย | NH = 1 (NH = 2 ยังได้ ALERT ตาม TC-R1-3) | [TC-R1-2](evidence/bughunt/results/TC-R1-2.json) | ALERT | OK |
| 2 | R2 หน้ากาก | NM = 2 (NM = 3 ยังได้ ALERT ตาม TC-R2-4) | [TC-R2-3](evidence/bughunt/results/TC-R2-3.json) | ALERT | WARN |
| 3 | R3 เสื้อสะท้อนแสง | NV × 100 = 50 × P (50% พอดี) | [TC-R3-2](evidence/bughunt/results/TC-R3-2.json) · [TC-PRI-4](evidence/bughunt/results/TC-PRI-4.json) | WARN | ALERT |

**ผลกระทบต่อเนื่องของข้อ 1** (ไม่นับเป็นบั๊กเพิ่ม): รายงานรายวันนับรูป `p5_nh1_nm0_nv0` เป็น OK

| Test Case | จุดตรวจ | ผลที่คาด (รวม OK WARN ALERT INVALID ERROR อัตรา สี) | ผลจริง |
|---|---|---|---|
| [TC-G9-1](evidence/bughunt/results/TC-G9-1.json) | OK 1 + ALERT 1 | 2 1 0 1 0 0 50.0 red | 2 2 0 0 0 0 100.0 none |
| [TC-G9-3](evidence/bughunt/results/TC-G9-3.json) | วันที่ 23 ก่อนและหลังแก้ | 2 0 1 1 0 0 0.0 red | 2 1 1 0 0 0 50.0 red |

G3–G6: เคส TC-G3-1, TC-G4-1/2, TC-G5-1 และ TC-G6-1/2/3 ผ่านทั้งหมด จึงไม่พบบั๊กของ `BUG_MODE` ในกลุ่มนี้

## 3. ความเป็น blind และข้อจำกัด

- **ไม่ได้เปิด `BUGS-SECRET.md`** และขณะรันยังไม่มีไฟล์นี้ใน `hw/docs/` ตัวเลข "3 จาก 3" จึงสรุปจากอาการที่เห็น (ผิด 3 กติกาตรงกับจำนวนที่โจทย์กำหนด) ยังไม่ได้เทียบกับเฉลย
- **ไม่ blind เต็มรูป:** กระดานกลางที่ต้องอ่านก่อนเริ่มมีบันทึกของ B05 ว่า `BUG_MODE=1` ทำให้ TC-PRI-4 ผิดเพราะ NV = 50% พอดี ผู้รันจึงเห็นคำใบ้ของ R3 ก่อนรัน ผลจับได้มาจากชุด D4 ที่ไม่ได้แก้ในรอบนี้ แต่ไม่ได้ตรวจว่าผู้เขียนชุดทดสอบเคยเห็นคำใบ้หรือไม่
- ไม่ได้อ่าน `lib/rules.js` ค่าขอบที่ผิดข้างต้นอนุมานจากผลทดสอบ
- ทดสอบกับ mock-ai เท่านั้น และไม่ได้สร้าง GIF สำหรับรอบนี้
- TC-BOOT-1 ไม่ผ่านด้วยจุดตรวจเรื่อง `.env.example` และ `commit unknown` เหมือนที่ TEST-REPORT ระบุ

## 4. หลักฐานและวิธีรันซ้ำ

อยู่ใน [evidence/bughunt/](evidence/bughunt/)

| ไฟล์ | เนื้อหา |
|---|---|
| [playwright.log](evidence/bughunt/playwright.log) | ล็อกการรันทั้งชุด |
| `results/*.json` | จุดตรวจรายข้อ 50 ไฟล์ |
| [summary.txt](evidence/bughunt/summary.txt) | ข้อที่ไม่ผ่านเทียบกับ D4 |
| [bug-mode.txt](evidence/bughunt/bug-mode.txt) | `BUG_MODE` ใน container หลังรันชุดทดสอบ = 1 |
| [bug-mode-restored.txt](evidence/bughunt/bug-mode-restored.txt) | คืนเว็บเป็น `BUG_MODE=0` แล้ว |
| [code-sha256.txt](evidence/bughunt/code-sha256.txt) | SHA-256 ของโค้ดใน container ก่อนรัน (ค่าขึ้นต้นตรงกับรอบ D4) |

รันจาก `hw/test/e2e` (ชุดนี้ล้างฐานจำลอง ห้ามใช้กับฐานจริง)

```bash
B="$(cd .. && pwd)/evidence/bughunt"
BUG_MODE=1 E2E_OUT="$B" E2E_GIF_DIR="$B/gif" E2E_RAW=/tmp/bughunt-raw npx playwright test --output="$B/test-results"
(cd ../../app && docker compose up -d web)   # คืนเป็น BUG_MODE=0 (ค่าเริ่มต้น)
```
