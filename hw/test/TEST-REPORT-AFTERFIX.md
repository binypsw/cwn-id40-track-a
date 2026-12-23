# SiteGate · ผล e2e หลังแก้ F1 (งาน F2)

run trackA-fix-20261223 · Claude yolo2 · 23 ธ.ค. 2569 เวลา 22:02:04–22:03:30 น. เวลาไทย · AI_MODE=mock · รอบเดียว ไม่มีการลองซ้ำ

## 1. สรุป

**ผ่าน 49/50 · ไม่ผ่าน 1 (TC-BOOT-1) · รันไม่ได้ 0 · จุดตรวจตรง 598/603** ผลเท่ากับ [TEST-REPORT.md](TEST-REPORT.md) ทุก TC และทุกจุดตรวจ **ยังไม่ผ่านเกณฑ์ 50/50 ของแผน**

| รอบ | โค้ด | ผ่าน | ไม่ผ่าน | จุดตรวจตรง |
|---|---|---|---|---|
| รอบ 2 ([d4-run2](evidence/d4-run2)) | ก่อน patch | 49/50 | TC-BOOT-1 | 597/603 |
| รอบ 3 = TEST-REPORT.md ([d4](evidence/d4)) | หลัง patch | 49/50 | TC-BOOT-1 | 598/603 |
| รอบนี้ ([afterfix](evidence/afterfix)) | หลัง patch, build ใหม่ | 49/50 | TC-BOOT-1 | 598/603 |

**TEST-REPORT.md ไม่ใช่ผลก่อนแก้** รอบ 3 รันหลังใช้ patch แล้ว และ F1 ไม่ได้แก้โค้ดเพิ่ม (ดู [FIX-B05.md](FIX-B05.md)) SHA-256 ของ `lib/rules.js`, `dispatcher/index.js` และ `lib/api.js` ในคอนเทนเนอร์ตรงกันทั้งสองรอบ รอบนี้จึงยืนยันว่าผลซ้ำได้ ส่วนการเทียบก่อนกับหลังแก้ให้ดูรอบ 2

## 2. ข้อที่ไม่ผ่านและข้อที่ต่าง

- **TC-BOOT-1 ไม่ผ่าน (14/19) เหมือนเดิม:** ป้ายทั้ง 5 หน้าขึ้น `commit unknown` เพราะ `app/.git` เป็นโฟลเดอร์ว่าง สำเนาที่ใช้รันคงสภาพนี้ไว้ ต้อง commit ลง repository จริงแล้วรันซ้ำจาก clone
- **เทียบกับ TEST-REPORT.md:** ไม่มี TC หรือจุดตรวจใดเปลี่ยนผล ค่าที่ต่างมี 2 จุดและผ่านทั้งสองรอบ
  - TC-KEY-1: request ID เป็นค่าใหม่ทุกคำขอ และรอบนี้ตอบโดย 8101 (เดิม 8201)
  - TC-LB-1: 30 รูปเสร็จใน 3.6 s (เดิม 3.4 s, เกณฑ์ 60 s)
- **เทียบกับรอบ 2 (ก่อน patch):** จุดตรวจที่ตรงเพิ่ม 1 จุดอยู่ใน TC-BOOT-1 คือมี `.env.example` แล้ว ไม่ได้มาจาก patch

## 3. วิธีรันที่ต่างจากเดิม

- **แยกจากระบบเดิม:** รันบนสำเนาใน `/tmp` ด้วย Compose project `hw40fix` พอร์ต 13431–13435 (เว็บ) และ 18081–18085 (NGINX) หลังรันปิดและลบ volume แล้ว project เดิม `hw-40a-jfk4by` ยังทำงานอยู่
- **รันขนาน:** ไฟล์ spec ทั้ง 5 รันพร้อมกัน แต่ละไฟล์มี db, nginx, mock และ web ของตัวเอง รอบเดิมรันเรียงกันบนชุดเดียว ใช้ 88 s แทน 5.4 นาที ระยะเวลาต่อข้อจึงเทียบกันได้คร่าว ๆ เท่านั้น
- **ปรับสคริปต์เฉพาะในสำเนา 3 บรรทัด:** ชื่อ service, ที่อยู่ล็อก และพอร์ต NGINX ค่าคาดและจุดตรวจไม่ได้แก้ ([diff](evidence/afterfix/harness/e2e-copy.diff) · [compose ที่ใช้](evidence/afterfix/harness/compose.json))
- **build:** ไม่ใช้ cache แต่ใช้ `--network=host` สำเร็จใน 41 s ([ล็อก](evidence/afterfix/build-nocache.log)) จากนั้น `docker compose up -d` ทั้ง 5 ชุดใช้ 7.6 s เว็บพร้อมภายใน 0.4 s หลังจากนั้น ไม่ได้ทดสอบ `up -d --build` ด้วยเครือข่ายปกติของ Docker

## 4. สิ่งที่ผลนี้ยังไม่ยืนยัน

- ชุด 50 ข้อไม่ครอบคลุม CR-01, CR-02, CR-04, CR-08 และ CR-09 โดยตรง หลักฐานของข้อเหล่านี้คือ regression 10/10 ใน FIX-B05.md ซึ่งงานนี้ไม่ได้รันซ้ำ
- ไม่ได้สร้าง GIF ใหม่ GIF ใน `hw/evidence/gif` เป็นของรอบ 3
- ไม่ได้ทดสอบ GPU จริง และข้อจำกัดอื่นในส่วนที่ 3 ของ TEST-REPORT.md ยังใช้กับรอบนี้

## 5. ผลราย TC

ตัวเลขคือจุดตรวจที่ตรง/ทั้งหมด

| รหัส | รอบ 2 ก่อน patch | TEST-REPORT.md (รอบ 3) | รอบนี้ | เทียบรอบ 3 | เวลา รอบ 3 → รอบนี้ | ผลดิบ |
|---|---|---|---|---|---|---|
| TC-R1-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.3 → 3.6 s | [ดู](evidence/afterfix/results/TC-R1-1.json) |
| TC-R1-2 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R1-2.json) |
| TC-R1-3 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.3 s | [ดู](evidence/afterfix/results/TC-R1-3.json) |
| TC-R2-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R2-1.json) |
| TC-R2-2 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.3 s | [ดู](evidence/afterfix/results/TC-R2-2.json) |
| TC-R2-3 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R2-3.json) |
| TC-R2-4 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.3 s | [ดู](evidence/afterfix/results/TC-R2-4.json) |
| TC-R3-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R3-1.json) |
| TC-R3-2 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.3 s | [ดู](evidence/afterfix/results/TC-R3-2.json) |
| TC-R3-3 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.3 s | [ดู](evidence/afterfix/results/TC-R3-3.json) |
| TC-R4-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R4-1.json) |
| TC-R4-2 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R4-2.json) |
| TC-R4-3 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R4-3.json) |
| TC-R4-4 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R4-4.json) |
| TC-R4-5 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-R4-5.json) |
| TC-R4-6 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.3 s | [ดู](evidence/afterfix/results/TC-R4-6.json) |
| TC-PRI-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-PRI-1.json) |
| TC-MOCK-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-MOCK-1.json) |
| TC-R3-0 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-R3-0.json) |
| TC-R3-4 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.2 s | [ดู](evidence/afterfix/results/TC-R3-4.json) |
| TC-R3-5 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-R3-5.json) |
| TC-PRI-2 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-PRI-2.json) |
| TC-PRI-3 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-PRI-3.json) |
| TC-PRI-4 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 2.1 → 2.1 s | [ดู](evidence/afterfix/results/TC-PRI-4.json) |
| TC-BOOT-1 | FAIL 13/19 | FAIL 14/19 | **FAIL** 14/19 | เท่าเดิม | 5.0 → 5.6 s | [ดู](evidence/afterfix/results/TC-BOOT-1.json) |
| TC-AUTH-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 6.5 → 8.1 s | [ดู](evidence/afterfix/results/TC-AUTH-1.json) |
| TC-RBAC-1 | PASS 13/13 | PASS 13/13 | **PASS** 13/13 | เท่าเดิม | 4.9 → 5.2 s | [ดู](evidence/afterfix/results/TC-RBAC-1.json) |
| TC-RBAC-2 | PASS 74/74 | PASS 74/74 | **PASS** 74/74 | เท่าเดิม | 11.7 → 11.0 s | [ดู](evidence/afterfix/results/TC-RBAC-2.json) |
| TC-API-1 | PASS 17/17 | PASS 17/17 | **PASS** 17/17 | เท่าเดิม | 6.0 → 6.0 s | [ดู](evidence/afterfix/results/TC-API-1.json) |
| TC-G1-1 | PASS 28/28 | PASS 28/28 | **PASS** 28/28 | เท่าเดิม | 12.6 → 12.6 s | [ดู](evidence/afterfix/results/TC-G1-1.json) |
| TC-G2-1 | PASS 17/17 | PASS 17/17 | **PASS** 17/17 | เท่าเดิม | 5.8 → 5.9 s | [ดู](evidence/afterfix/results/TC-G2-1.json) |
| TC-G2-2 | PASS 13/13 | PASS 13/13 | **PASS** 13/13 | เท่าเดิม | 5.3 → 5.3 s | [ดู](evidence/afterfix/results/TC-G2-2.json) |
| TC-G3-1 | PASS 28/28 | PASS 28/28 | **PASS** 28/28 | เท่าเดิม | 10.7 → 9.6 s | [ดู](evidence/afterfix/results/TC-G3-1.json) |
| TC-G4-1 | PASS 8/8 | PASS 8/8 | **PASS** 8/8 | เท่าเดิม | 7.3 → 7.8 s | [ดู](evidence/afterfix/results/TC-G4-1.json) |
| TC-G4-2 | PASS 2/2 | PASS 2/2 | **PASS** 2/2 | เท่าเดิม | 7.2 → 7.5 s | [ดู](evidence/afterfix/results/TC-G4-2.json) |
| TC-G5-1 | PASS 12/12 | PASS 12/12 | **PASS** 12/12 | เท่าเดิม | 6.8 → 7.0 s | [ดู](evidence/afterfix/results/TC-G5-1.json) |
| TC-G6-1 | PASS 16/16 | PASS 16/16 | **PASS** 16/16 | เท่าเดิม | 8.4 → 8.8 s | [ดู](evidence/afterfix/results/TC-G6-1.json) |
| TC-G6-2 | PASS 15/15 | PASS 15/15 | **PASS** 15/15 | เท่าเดิม | 11.4 → 11.9 s | [ดู](evidence/afterfix/results/TC-G6-2.json) |
| TC-G6-3 | PASS 3/3 | PASS 3/3 | **PASS** 3/3 | เท่าเดิม | 3.0 → 3.3 s | [ดู](evidence/afterfix/results/TC-G6-3.json) |
| TC-LIST-1 | PASS 10/10 | PASS 10/10 | **PASS** 10/10 | เท่าเดิม | 28.6 → 28.2 s | [ดู](evidence/afterfix/results/TC-LIST-1.json) |
| TC-G8-1 | PASS 11/11 | PASS 11/11 | **PASS** 11/11 | เท่าเดิม | 6.4 → 7.1 s | [ดู](evidence/afterfix/results/TC-G8-1.json) |
| TC-G8-2 | PASS 13/13 | PASS 13/13 | **PASS** 13/13 | เท่าเดิม | 9.9 → 10.2 s | [ดู](evidence/afterfix/results/TC-G8-2.json) |
| TC-G9-1 | PASS 21/21 | PASS 21/21 | **PASS** 21/21 | เท่าเดิม | 9.2 → 9.2 s | [ดู](evidence/afterfix/results/TC-G9-1.json) |
| TC-G9-2 | PASS 8/8 | PASS 8/8 | **PASS** 8/8 | เท่าเดิม | 31.4 → 32.5 s | [ดู](evidence/afterfix/results/TC-G9-2.json) |
| TC-G9-3 | PASS 8/8 | PASS 8/8 | **PASS** 8/8 | เท่าเดิม | 5.3 → 5.2 s | [ดู](evidence/afterfix/results/TC-G9-3.json) |
| TC-G10-1 | PASS 10/10 | PASS 10/10 | **PASS** 10/10 | เท่าเดิม | 16.4 → 16.2 s | [ดู](evidence/afterfix/results/TC-G10-1.json) |
| TC-G11-1 | PASS 6/6 | PASS 6/6 | **PASS** 6/6 | เท่าเดิม | 4.9 → 4.8 s | [ดู](evidence/afterfix/results/TC-G11-1.json) |
| TC-KEY-1 | PASS 6/6 | PASS 6/6 | **PASS** 6/6 | เท่าเดิม | 4.5 → 6.0 s | [ดู](evidence/afterfix/results/TC-KEY-1.json) |
| TC-LB-1 | PASS 11/11 | PASS 11/11 | **PASS** 11/11 | เท่าเดิม | 6.3 → 6.8 s | [ดู](evidence/afterfix/results/TC-LB-1.json) |
| TC-FO-1 | PASS 9/9 | PASS 9/9 | **PASS** 9/9 | เท่าเดิม | 34.3 → 35.0 s | [ดู](evidence/afterfix/results/TC-FO-1.json) |

**หลักฐาน:** ล็อก Playwright [1](evidence/afterfix/playwright-part1.log) [2](evidence/afterfix/playwright-part2.log) [3](evidence/afterfix/playwright-part3.log) [4](evidence/afterfix/playwright-part4.log) [5](evidence/afterfix/playwright-part5.log) · [SHA-256 และค่า env ในคอนเทนเนอร์](evidence/afterfix/build.json) · [ผลเทียบ](evidence/afterfix/compare.json)
