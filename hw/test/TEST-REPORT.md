# SiteGate · ผลทดสอบเว็บโหมดจำลอง (D4)

ผู้สอบ 40 · แทร็ก A ข้อ 7 · `hw-40a-jfk4by` · ชุดทดสอบของ B12 · รอบ 3 รันโดย B14 (yolo1 · Claude Code) · 2026-12-23 21:36:17 น. เวลาไทย

## 1. สรุป

**ผ่าน 49/50 ข้อ · ไม่ผ่าน 1 · รันไม่ได้ 0** (TC-BOOT-1) จุดตรวจตรง 598/603 จุด ใช้เวลา 5.4 นาที รันทั้งชุดครั้งเดียว ไม่มีการลองซ้ำอัตโนมัติ

**เว็บยังไม่ผ่านเกณฑ์ของแผนตามตัวอักษร** เพราะแผนกำหนดให้ผ่านครบ 50 ข้อ กติกา R1–R4 และ G1–G12 ผ่านทุกข้อที่ทดสอบ ข้อที่เหลือคือ TC-BOOT-1 ซึ่งต้องมี commit ให้แสดงบนป้าย ข้อนี้ผ่าน 19/19 เมื่อรันจาก clone ชั่วคราวที่มี commit แต่ไม่นับรวมใน 49/50

รอบนี้เป็นผลของโค้ดที่ใช้ patch ใน [CODE-REVIEW.md](CODE-REVIEW.md) แล้ว ข้อผิด CR-01, CR-02, CR-04, CR-08 และ CR-09 ทดสอบแยกกับระบบจริง ผ่าน 10/10 จุด ([ผลดิบ](evidence/b14/cr-regression.json) · [สคริปต์](regression/cr-regression.mjs))

| เกณฑ์ของแผน (เว็บ mock รอบปกติ) | ผลจริง | ตัดสิน |
|---|---|---|
| PASS 50/50, FAIL 0, BLOCKED 0 | 49 / 1 / 0 | **ไม่ผ่าน** |
| มีผลและ GIF ครบ 50/50 | ผล 50 · GIF 50 | ผ่าน |
| เปิดพร้อมภายใน 600 s | ฐานใหม่: `up -d --build` 5.4 s แล้ว health พร้อมใน 0.9 s (เว็บ build จาก cache ดูส่วนที่ 3) | ผ่าน |
| ชุดปกติ 30/30 จบภายใน 60 s | 30/30 ใน 3.4 s | ผ่าน |
| failover 20/20 | 20/20 | ผ่าน |

## 2. ข้อที่ไม่ผ่านและสาเหตุ

| รหัส | รอบ | จัดเป็น | สาเหตุและหลักฐาน | สิ่งที่ต้องทำ |
|---|---|---|---|---|
| TC-BOOT-1 | รอบ 3 (รอบที่รายงาน) | **สภาพแวดล้อม** (ยังไม่มี commit) | ป้ายทั้ง 5 หน้าขึ้น `commit unknown` เพราะ `app/.git` เป็นโฟลเดอร์ว่าง จุดตรวจอื่น 14 จุดตรง รวมถึง `.env.example` ที่เคยขาด เมื่อ commit สำเนาลง repo ชั่วคราวแล้ว clone ใหม่ ข้อนี้ผ่าน 19/19 ([ผลดิบ](evidence/b14/fresh-clone-TC-BOOT-1.json) · [ล็อก](evidence/b14/fresh-clone.log)) โค้ดป้ายจึงไม่ผิด | commit งานลง repository จริง แล้วรันข้อนี้ซ้ำจาก clone ของ repository นั้น |
| TC-G9-3 | รอบ 1 เท่านั้น | **สคริปต์ผิด** | ตัวช่วยอ่านฐานใน `e2e/lib/env.mjs` ใช้ชื่อ `t` ซ้ำกับชื่อคอลัมน์ `t` ฐานจึงคืนเฉพาะเวลา ไม่คืนทั้งแถว เวลาที่อ่านได้ถูกต้อง และจุดตรวจรายงานอีก 7 จุดตรงตั้งแต่รอบแรก | แก้ชื่อในตัวช่วยแล้ว รอบ 2 ผ่าน ไม่ต้องแก้เว็บ |

**ประวัติการรัน** รอบ 1 เวลา 20:58:46 น. ได้ 48/50 เก็บผลเดิมไว้ที่ [evidence/d4-run1](evidence/d4-run1) โดยกลุ่ม 1 รันแยกก่อนกลุ่มอื่น รอบ 2 เวลา 21:15:45 น. ได้ 49/50 หลังแก้สคริปต์ ก่อนใช้ patch ([evidence/d4-run2](evidence/d4-run2) ลิงก์ GIF ในรายงานเก่าชี้ไปยัง GIF ของรอบ 3 แล้ว) รอบ 3 คือรอบนี้ รันทั้งชุดบนฐานข้อมูลเปล่าหลังใช้ patch และเพิ่ม `.env.example` ไม่ได้แก้สคริปต์หรือค่าคาดระหว่างรอบ 2 กับรอบ 3

## 3. สิ่งที่ผลนี้ยังไม่ยืนยัน

- **ชุด 50 ข้อไม่ครอบคลุมการคืนคิวและการล็อกแถว:** CR-01, CR-02, CR-04, CR-08 และ CR-09 ตรวจด้วยสคริปต์แยก ซึ่งตั้งสถานะบางส่วนด้วย SQL และใช้ upstream ปลอมสำหรับ CR-04 สคริปต์นี้ไม่ได้รันกับโค้ดก่อนแก้ หลักฐานว่าโค้ดเดิมผิดอยู่ใน CODE-REVIEW.md
- **การ build ครั้งแรกบนเครื่องใหม่:** เวลาเปิดระบบในส่วนที่ 1 ใช้ cache ของ `npm ci` เมื่อ build แบบไม่ใช้ cache ด้วยเครือข่ายปกติของ Docker บนเครื่องนี้ `npm ci` ล้มเหลวหลัง 141 วินาที ([ล็อก](evidence/b14/coldbuild-default.log)) แต่ด้วย `--network=host` สำเร็จใน 41 วินาที ([ล็อก](evidence/b14/coldbuild-host.log)) B12 พบว่าสาเหตุคือ container แปลงชื่อ `registry.npmjs.org` ไม่ได้ จึงยังไม่ได้ยืนยันการเปิดแบบไม่มี cache บนเครื่องอื่น
- **เวลา 60 วินาทีของ G5:** ทดสอบขอบ 59,999 / 60,000 / 60,001 ms กับฟังก์ชันตัดสินใน container ไม่ได้รอ timeout จริงผ่าน Dispatcher
- **ข้อมูลที่ตั้งผ่านฐานจำลอง:** เวลารับใน TC-G9-3 และ TC-G11-1 กับแถว `PROCESSING` ใน TC-G6-1 และ TC-G9-1 เขียนด้วย SQL ส่วน TC-G4-1 ใช้ trigger ชั่วคราวเพื่อบันทึกสถานะ แล้วลบออกเมื่อจบข้อ
- **ข้อมูลตั้งต้นจำนวนมาก** ส่งผ่าน API ใน session เดียวกัน การกระทำหลักของแต่ละข้อทำบนหน้าเว็บ ยกเว้นเมทริกซ์ API ใน TC-RBAC-2 และคำขอตรงใน TC-API-1 กับ TC-KEY-1
- **GPU และคุณภาพโมเดล:** ทุกข้อใช้ mock-ai จึงไม่ใช่หลักฐานของ YOLO11s, p95 หรือ failover บน GPU จริง (C1–C4)

## 4. ผลรายข้อ

ช่อง "ผลจริง" ยกจุดตรวจหลักมาแสดง จุดตรวจทั้งหมดอยู่ในผลดิบ ค่ารายงานใน TC-G8-2 ถึง TC-G10-1 เรียงเป็น รวม OK WARN ALERT INVALID ERROR อัตรา และสี (red หรือ none) เวลาเป็นเวลาไทยที่เริ่มข้อนั้นและระยะเวลาที่ใช้

### กลุ่ม 1 · ผลรายภาพ (R1–R4, G7, mock)

| รหัส | อินพุต | ผลที่คาด | ผลจริง | จุดตรวจ | ผล | เวลา | หลักฐาน |
|---|---|---|---|---|---|---|---|
| TC-R1-1 | p5_nh0_nm0_nv0.jpg | 5,0,0,0 → OK | 5,0,0,0 → OK | 9/9 | **PASS** | 21:36:17 · 2.3 s | [GIF](../evidence/gif/TC-R1-1.gif) · [ผลดิบ](evidence/d4/results/TC-R1-1.json) |
| TC-R1-2 | p5_nh1_nm0_nv0.jpg | 5,1,0,0 → ALERT | 5,1,0,0 → ALERT | 9/9 | **PASS** | 21:36:20 · 2.1 s | [GIF](../evidence/gif/TC-R1-2.gif) · [ผลดิบ](evidence/d4/results/TC-R1-2.json) |
| TC-R1-3 | p5_nh2_nm0_nv0.jpg | 5,2,0,0 → ALERT | 5,2,0,0 → ALERT | 9/9 | **PASS** | 21:36:22 · 2.1 s | [GIF](../evidence/gif/TC-R1-3.gif) · [ผลดิบ](evidence/d4/results/TC-R1-3.json) |
| TC-R2-1 | p5_nh0_nm0_nv0.jpg | 5,0,0,0 → OK | 5,0,0,0 → OK | 9/9 | **PASS** | 21:36:24 · 2.1 s | [GIF](../evidence/gif/TC-R2-1.gif) · [ผลดิบ](evidence/d4/results/TC-R2-1.json) |
| TC-R2-2 | p5_nh0_nm1_nv0.jpg | 5,0,1,0 → WARN | 5,0,1,0 → WARN | 9/9 | **PASS** | 21:36:26 · 2.1 s | [GIF](../evidence/gif/TC-R2-2.gif) · [ผลดิบ](evidence/d4/results/TC-R2-2.json) |
| TC-R2-3 | p5_nh0_nm2_nv0.jpg | 5,0,2,0 → ALERT | 5,0,2,0 → ALERT | 9/9 | **PASS** | 21:36:28 · 2.1 s | [GIF](../evidence/gif/TC-R2-3.gif) · [ผลดิบ](evidence/d4/results/TC-R2-3.json) |
| TC-R2-4 | p5_nh0_nm3_nv0.jpg | 5,0,3,0 → ALERT | 5,0,3,0 → ALERT | 9/9 | **PASS** | 21:36:30 · 2.1 s | [GIF](../evidence/gif/TC-R2-4.gif) · [ผลดิบ](evidence/d4/results/TC-R2-4.json) |
| TC-R3-1 | p4_nh0_nm0_nv1.jpg | 4,0,0,1 → WARN | 4,0,0,1 → WARN | 9/9 | **PASS** | 21:36:33 · 2.1 s | [GIF](../evidence/gif/TC-R3-1.gif) · [ผลดิบ](evidence/d4/results/TC-R3-1.json) |
| TC-R3-2 | p4_nh0_nm0_nv2.jpg | 4,0,0,2 → WARN | 4,0,0,2 → WARN | 9/9 | **PASS** | 21:36:35 · 2.1 s | [GIF](../evidence/gif/TC-R3-2.gif) · [ผลดิบ](evidence/d4/results/TC-R3-2.json) |
| TC-R3-3 | p4_nh0_nm0_nv3.jpg | 4,0,0,3 → ALERT | 4,0,0,3 → ALERT | 9/9 | **PASS** | 21:36:37 · 2.1 s | [GIF](../evidence/gif/TC-R3-3.gif) · [ผลดิบ](evidence/d4/results/TC-R3-3.json) |
| TC-R4-1 | p0_nh0_nm0_nv0.jpg | 0,0,0,0 → INVALID | 0,0,0,0 → INVALID | 9/9 | **PASS** | 21:36:39 · 2.1 s | [GIF](../evidence/gif/TC-R4-1.gif) · [ผลดิบ](evidence/d4/results/TC-R4-1.json) |
| TC-R4-2 | p1_nh0_nm0_nv0.jpg | 1,0,0,0 → OK | 1,0,0,0 → OK | 9/9 | **PASS** | 21:36:41 · 2.1 s | [GIF](../evidence/gif/TC-R4-2.gif) · [ผลดิบ](evidence/d4/results/TC-R4-2.json) |
| TC-R4-3 | p2_nh0_nm0_nv0.jpg | 2,0,0,0 → OK | 2,0,0,0 → OK | 9/9 | **PASS** | 21:36:43 · 2.1 s | [GIF](../evidence/gif/TC-R4-3.gif) · [ผลดิบ](evidence/d4/results/TC-R4-3.json) |
| TC-R4-4 | p15_nh0_nm0_nv0.jpg | 15,0,0,0 → OK | 15,0,0,0 → OK | 9/9 | **PASS** | 21:36:45 · 2.1 s | [GIF](../evidence/gif/TC-R4-4.gif) · [ผลดิบ](evidence/d4/results/TC-R4-4.json) |
| TC-R4-5 | p16_nh0_nm0_nv0.jpg | 16,0,0,0 → INVALID | 16,0,0,0 → INVALID | 9/9 | **PASS** | 21:36:47 · 2.1 s | [GIF](../evidence/gif/TC-R4-5.gif) · [ผลดิบ](evidence/d4/results/TC-R4-5.json) |
| TC-R4-6 | p17_nh0_nm0_nv0.jpg | 17,0,0,0 → INVALID | 17,0,0,0 → INVALID | 9/9 | **PASS** | 21:36:50 · 2.1 s | [GIF](../evidence/gif/TC-R4-6.gif) · [ผลดิบ](evidence/d4/results/TC-R4-6.json) |
| TC-PRI-1 | p16_nh1_nm0_nv0.jpg | 16,1,0,0 → INVALID | 16,1,0,0 → INVALID | 9/9 | **PASS** | 21:36:52 · 2.1 s | [GIF](../evidence/gif/TC-PRI-1.gif) · [ผลดิบ](evidence/d4/results/TC-PRI-1.json) |
| TC-MOCK-1 | gate.jpg | 3,0,0,0 → OK | 3,0,0,0 → OK | 9/9 | **PASS** | 21:36:54 · 2.1 s | [GIF](../evidence/gif/TC-MOCK-1.gif) · [ผลดิบ](evidence/d4/results/TC-MOCK-1.json) |
| TC-R3-0 | p4_nh0_nm0_nv0.png | 4,0,0,0 → OK | 4,0,0,0 → OK | 9/9 | **PASS** | 21:36:56 · 2.1 s | [GIF](../evidence/gif/TC-R3-0.gif) · [ผลดิบ](evidence/d4/results/TC-R3-0.json) |
| TC-R3-4 | p5_nh0_nm0_nv2.jpg | 5,0,0,2 → WARN | 5,0,0,2 → WARN | 9/9 | **PASS** | 21:36:58 · 2.1 s | [GIF](../evidence/gif/TC-R3-4.gif) · [ผลดิบ](evidence/d4/results/TC-R3-4.json) |
| TC-R3-5 | p5_nh0_nm0_nv3.jpg | 5,0,0,3 → ALERT | 5,0,0,3 → ALERT | 9/9 | **PASS** | 21:37:00 · 2.1 s | [GIF](../evidence/gif/TC-R3-5.gif) · [ผลดิบ](evidence/d4/results/TC-R3-5.json) |
| TC-PRI-2 | p5_nh0_nm1_nv3.jpg | 5,0,1,3 → ALERT | 5,0,1,3 → ALERT | 9/9 | **PASS** | 21:37:02 · 2.1 s | [GIF](../evidence/gif/TC-PRI-2.gif) · [ผลดิบ](evidence/d4/results/TC-PRI-2.json) |
| TC-PRI-3 | p0_nh1_nm1_nv1.jpg | 0,1,1,1 → INVALID | 0,1,1,1 → INVALID | 9/9 | **PASS** | 21:37:04 · 2.1 s | [GIF](../evidence/gif/TC-PRI-3.gif) · [ผลดิบ](evidence/d4/results/TC-PRI-3.json) |
| TC-PRI-4 | p6_nh0_nm1_nv3_a.jpg | 6,0,1,3 → WARN | 6,0,1,3 → WARN | 9/9 | **PASS** | 21:37:07 · 2.1 s | [GIF](../evidence/gif/TC-PRI-4.gif) · [ผลดิบ](evidence/d4/results/TC-PRI-4.json) |

### กลุ่ม 2 · เปิดระบบ สิทธิ์ และการรับชุด

| รหัส | อินพุต | ผลที่คาด | ผลจริง | จุดตรวจ | ผล | เวลา | หลักฐาน |
|---|---|---|---|---|---|---|---|
| TC-BOOT-1 | สามคำสั่งเปิดระบบ แล้วเปิด 5 หน้า | health 200 ใน 600 s · .env.example มีอยู่ · build-stamp ครบ 5 หน้า ตรง tag, mock, HEAD 7 ตัว และเวลา UTC ใหม่ | มี hw/app/.env.example (คำสั่ง cp ใช้ได้) = true · health พร้อมภายใน 600 s หลัง compose up = true · เวลา UTC ใหม่กว่าเดิมหลังโหลดซ้ำ = true · /login: tag และโหมด = [hw-40a-jfk4by,mock] · /login: commit = unknown · /submit: commit = unknown · /results: commit = unknown · /report: commit = unknown · /telemetry: commit = unknown | 14/19 | **FAIL** | 21:37:09 · 5.0 s | [GIF](../evidence/gif/TC-BOOT-1.gif) · [ผลดิบ](evidence/d4/results/TC-BOOT-1.json) |
| TC-AUTH-1 | staff1 รหัสผิด แล้วล็อกอินครบ 4 บัญชี · gate.jpg | 401 + login-error · 200 ทั้ง 4 ไปหน้าตามบทบาท · gate.jpg OK | รหัสผิด: HTTP = 401 · รหัสผิด: ไม่มี session = 401 · staff1: HTTP และหน้าแรก = [200,/submit] · staff2: HTTP และหน้าแรก = [200,/submit] · reviewer1: HTTP และหน้าแรก = [200,/results] · admin1: HTTP และหน้าแรก = [200,/telemetry] · ส่ง gate.jpg = 201 · gate.jpg = OK | 9/9 | **PASS** | 21:37:16 · 6.5 s | [GIF](../evidence/gif/TC-AUTH-1.gif) · [ผลดิบ](evidence/d4/results/TC-AUTH-1.json) |
| TC-RBAC-1 | gate_U1.jpg (staff1) · gate_U2.jpg (staff2) | staff เห็น 1 รูปของตน ไม่มีปุ่มแก้ · reviewer เห็น 2 ไซต์พร้อมปุ่ม · admin อ่านผลไม่ได้ | staff1 หน้าผล = [[gate_U1.jpg,U1]] · staff1 ปุ่ม override-open = 0 · staff2 หน้าผล = [[gate_U2.jpg,U2]] · staff2 ปุ่ม override-open = 0 · reviewer1 เห็นไซต์ = [U1,U2] · reviewer1 ปุ่ม override-open = 2 · admin1 เปิด /results = /login · admin1 GET /api/items = 403 | 13/13 | **PASS** | 21:37:22 · 4.9 s | [GIF](../evidence/gif/TC-RBAC-1.gif) · [ผลดิบ](evidence/d4/results/TC-RBAC-1.json) |
| TC-RBAC-2 | 5 หน้าและ 6 API × staff1, staff2, reviewer1, admin1, ไม่มี session | ตรงตารางสิทธิ์ · ผิดบทบาท 403 · ไม่มี session 401 · การปฏิเสธไม่เปลี่ยนข้อมูล | staff1 API 3 override = 403 · staff1 API 3 override: ข้อมูลคงเดิม = {batches:3,items:3,blobs:3,overrides:0} · reviewer1 API 3 override = 200 · admin1 API 2 results = 403 · admin1 API 2 results: ข้อมูลคงเดิม = {batches:4,items:4,blobs:4,overrides:1} · none API 2 results = 401 · none API 2 results: ข้อมูลคงเดิม = {batches:4,items:4,blobs:4,overrides:1} · ประวัติแก้ผลทั้งหมด (reviewer1 เท่านั้น) = 1 | 74/74 | **PASS** | 21:37:27 · 11.7 s | [GIF](../evidence/gif/TC-RBAC-2.gif) · [ผลดิบ](evidence/d4/results/TC-RBAC-2.json) |
| TC-API-1 | reset และ paused โดยไม่มี key, key ผิด, key ถูก | ผิด 403 สถานะคงเดิม · ถูก 200 ล้างผล ประวัติ รายงาน ตัวนับ คงบัญชี เลขเริ่ม 1 | reset key=null = 403 · paused=false key=null = 403 · reset key=wrong-key = 403 · paused=false key=wrong-key = 403 · หลัง reset = {batches:0,items:0,blobs:0,overrides:0} · รายการใหม่ seq และสถานะ = [1,OK] | 17/17 | **PASS** | 21:37:39 · 6.0 s | [GIF](../evidence/gif/TC-API-1.gif) · [ผลดิบ](evidence/d4/results/TC-API-1.json) |
| TC-G1-1 | ปกติ 0, 1, 2, 29, 30, 31 รูป | 0 และ 31 ปฏิเสธ G1_BATCH_SIZE · ที่เหลือรับและ OK ครบ | 0 รูป: HTTP และรหัส = [400,G1_BATCH_SIZE] · 1 รูป: HTTP = 201 · 1 รูป: OK ครบ = 1 · 2 รูป: HTTP = 201 · 2 รูป: OK ครบ = 2 · 29 รูป: HTTP = 201 · 29 รูป: OK ครบ = 29 · 30 รูป: HTTP = 201 · 30 รูป: OK ครบ = 30 · 31 รูป: HTTP และรหัส = [400,G1_BATCH_SIZE] | 28/28 | **PASS** | 21:37:45 · 12.6 s | [GIF](../evidence/gif/TC-G1-1.gif) · [ผลดิบ](evidence/d4/results/TC-G1-1.json) |
| TC-G2-1 | JPG 5,242,879 · 5,242,880 · 29 รูปเล็ก + 5,242,881 ไบต์ | สองขนาดแรกรับและ OK · ชุดที่สามปฏิเสธทั้ง 30 G2_FILE_SIZE | 5242879 ไบต์: HTTP = 201 · 5242879 ไบต์: OK ครบ = 1 · 5242880 ไบต์: HTTP = 201 · 5242880 ไบต์: OK ครบ = 1 · 29 + 5242881 ไบต์: HTTP และรหัส = [400,G2_FILE_SIZE] | 17/17 | **PASS** | 21:37:57 · 5.8 s | [GIF](../evidence/gif/TC-G2-1.gif) · [ผลดิบ](evidence/d4/results/TC-G2-1.json) |
| TC-G2-2 | .jpg + .JPEG + .PNG · JPG 29 + GIF 1 · JPG ว่าง | รับ 3 OK · G2_FILE_TYPE · G2_FILE_SIZE | สามนามสกุล: HTTP = 201 · สามนามสกุล: OK ครบ = 3 · 29 JPG + GIF: HTTP และรหัส = [400,G2_FILE_TYPE] · JPG ว่าง: HTTP และรหัส = [400,G2_FILE_SIZE] | 13/13 | **PASS** | 21:38:03 · 5.3 s | [GIF](../evidence/gif/TC-G2-2.gif) · [ผลดิบ](evidence/d4/results/TC-G2-2.json) |
| TC-G3-1 | ด่วน 0, 1, 2, 4, 5, 6 รูป | 0 → G1_BATCH_SIZE · 1, 2, 4, 5 รับ data-urgent=true · 6 → G3_URGENT_SIZE | ด่วน 0: HTTP และรหัส = [400,G1_BATCH_SIZE] · ด่วน 1: HTTP = 201 · ด่วน 1: data-urgent=true = 1 · ด่วน 2: HTTP = 201 · ด่วน 2: data-urgent=true = 2 · ด่วน 4: HTTP = 201 · ด่วน 4: data-urgent=true = 4 · ด่วน 5: HTTP = 201 · ด่วน 5: data-urgent=true = 5 · ด่วน 6: HTTP และรหัส = [400,G3_URGENT_SIZE] | 28/28 | **PASS** | 21:38:09 · 10.7 s | [GIF](../evidence/gif/TC-G3-1.gif) · [ผลดิบ](evidence/d4/results/TC-G3-1.json) |

### กลุ่ม 3 · Outbox การลองซ้ำและเพดานคิว

| รหัส | อินพุต | ผลที่คาด | ผลจริง | จุดตรวจ | ผล | เวลา | หลักฐาน |
|---|---|---|---|---|---|---|---|
| TC-G4-1 | พัก · N01–10 · ด่วน U01–05, U06–10 · เปิด | 20 แถว QUEUED ก่อนเปิด · ผ่าน PROCESSING · seq U01–04 N01 U05–08 N02 U09–10 N03–10 | Outbox ก่อนเปิด = {batches:3,items:20,waiting:20,linked:20} · ลำดับหยิบ = [U01,U02,U03,U04,N01,U05,U06,U07,U08,N02,U09,U10,N03,N04,N05,N06,N07,N08,N09,N10] · บันทึก PROCESSING และ OK ครบทุก ID = {processing:20,ok:20} | 8/8 | **PASS** | 21:38:19 · 7.3 s | [GIF](../evidence/gif/TC-G4-1.gif) · [ผลดิบ](evidence/d4/results/TC-G4-1.json) |
| TC-G4-2 | พัก · ด่วน 5+1 · เปิดจนจบ · พัก · ปกติ 1 ด่วน 1 · เปิด | ด่วน 6 รูปได้ seq 1–6 · ปกติได้ 7 · ด่วนใหม่ได้ 8 | ด่วนล้วน = [[1,U01],[2,U02],[3,U03],[4,U04],[5,U05],[6,U06]] · หลังเติม = [[7,N01],[8,U07]] | 2/2 | **PASS** | 21:38:27 · 7.2 s | [GIF](../evidence/gif/TC-G4-2.gif) · [ผลดิบ](evidence/d4/results/TC-G4-2.json) |
| TC-G5-1 | ok · fail2 · poison ในชุดเดียว แล้วส่ง poison ใหม่ | OK/1 · WARN/3 · ERROR/3 รวม 7 คำขอ ไม่มีครั้งที่ 4 · แถวใหม่ QUEUED/0 · ขอบ 60 s | ผล/จำนวนครั้ง = [OK/1,WARN/3,ERROR/3] · HTTP ต่อรูป = [[200],[500,500,200],[500,500,500]] · แถวใหม่และแถวเก่า = [[QUEUED,0,true],[ERROR,3,false]] · ฟังก์ชันตัดสิน 59,999 / 60,000 / 60,001 ms = [OK,OK,PROCESSING] | 12/12 | **PASS** | 21:38:34 · 6.8 s | [GIF](../evidence/gif/TC-G5-1.gif) · [ผลดิบ](evidence/d4/results/TC-G5-1.json) |
| TC-G6-1 | พัก · ปกติ 198 (U1 100, U2 98) · +1 +1 +1 · ด่วน 5 · +1 | 199, 200 รับ · เกินได้ 429 Retry-After 60 สองครั้ง · ด่วนรับ · Q=200 รวม 205 | telemetry-pending 199 = 199 · telemetry-pending 200 = 200 · เกินครั้งแรก = [429,G6_QUEUE_FULL,60,60] · ด่วน 5 = 201 · เกินครั้งที่สอง = [429,G6_QUEUE_FULL,60,60] · Q สุดท้าย = 200 · จำนวนแถว = 205 · เกินเมื่อมี PROCESSING 1 = [429,G6_QUEUE_FULL,60,60] · จำนวนแถวคงเดิม = 205 | 16/16 | **PASS** | 21:38:41 · 8.4 s | [GIF](../evidence/gif/TC-G6-1.gif) · [ผลดิบ](evidence/d4/results/TC-G6-1.json) |
| TC-G6-2 | Q=199 ส่ง 2 · Q=200 ส่ง 7,8,9,15,16,17,23,24,25,30 | 429 ทุกครั้ง · รอ 60 · แล้ว 60,60,120,120,120,180,180,180,240,240 | Q=199 n=2 = [429,G6_QUEUE_FULL,60,60] · Q=200 n=7 = [429,G6_QUEUE_FULL,60,60] · Q=200 n=8 = [429,G6_QUEUE_FULL,60,60] · Q=200 n=9 = [429,G6_QUEUE_FULL,120,120] · Q=200 n=15 = [429,G6_QUEUE_FULL,120,120] · Q=200 n=16 = [429,G6_QUEUE_FULL,120,120] · Q=200 n=17 = [429,G6_QUEUE_FULL,180,180] · Q=200 n=23 = [429,G6_QUEUE_FULL,180,180] · Q=200 n=24 = [429,G6_QUEUE_FULL,180,180] · Q=200 n=25 = [429,G6_QUEUE_FULL,240,240] · Q=200 n=30 = [429,G6_QUEUE_FULL,240,240] | 15/15 | **PASS** | 21:38:49 · 11.4 s | [GIF](../evidence/gif/TC-G6-2.gif) · [ผลดิบ](evidence/d4/results/TC-G6-2.json) |
| TC-G6-3 | Q=180 · staff1 และ staff2 ส่งปกติ 15 พร้อมกัน | 201 หนึ่งชุด · 429 รอ 120 หนึ่งชุด · Q=195 เพิ่ม 1 batch 15 items | ผลสองชุด = [[201,null],[429,120]] · แถวใหม่เป็นของไซต์ที่ชนะ = [{unit:U1,n:15}] · Q = 195 | 3/3 | **PASS** | 21:39:01 · 3.0 s | [GIF](../evidence/gif/TC-G6-3.gif) · [ผลดิบ](evidence/d4/results/TC-G6-3.json) |
| TC-LIST-1 | 9 × 30 แล้ว 29, 1, 1 รูป | เห็น 299, 300, 301 แถวในหน้าเดียว ใหม่สุดบน seq 1–301 ไม่ซ้ำไม่ขาด | 299: จำนวนแถว = 299 · 299: แถวบนสุด = p5_nh0_nm0_nv0_L_299.jpg · 300: จำนวนแถว = 300 · 300: แถวบนสุด = p5_nh0_nm0_nv0_L_300.jpg · 301: จำนวนแถว = 301 · 301: แถวบนสุด = p5_nh0_nm0_nv0_L_301.jpg | 10/10 | **PASS** | 21:39:04 · 28.6 s | [GIF](../evidence/gif/TC-LIST-1.gif) · [ผลดิบ](evidence/d4/results/TC-LIST-1.json) |

### กลุ่ม 4 · การแก้ผล รายงาน และ CSV

| รหัส | อินพุต | ผลที่คาด | ผลจริง | จุดตรวจ | ผล | เวลา | หลักฐาน |
|---|---|---|---|---|---|---|---|
| TC-G8-1 | WARN → OK: ช่องว่าง · “ผ่าน” · 9 ตัว · 9 code points มีอีโมจิ · 10 ตัว แล้ว → ALERT 11 ตัว | สี่ครั้งแรก 400 ไม่เปลี่ยน · สองครั้งหลัง 200 ประวัติ WARN → OK → ALERT ค่าเดิม WARN | เหตุผล “          ” = [400,true] · เหตุผล “ผ่าน” = [400,true] · เหตุผล “ 123456789 ” = [400,true] · เหตุผล “12345678😀” = [400,true] · หลังปฏิเสธ = [WARN,0] · 10 ตัวอักษร = 200 · 11 ตัวอักษร = 200 · สถานะและค่าเดิม = [ALERT,WARN] · หน้าจอมีผู้แก้ เวลา และเหตุผล = [true,true,true] | 11/11 | **PASS** | 21:39:32 · 6.4 s | [GIF](../evidence/gif/TC-G8-1.gif) · [ผลดิบ](evidence/d4/results/TC-G8-1.json) |
| TC-G8-2 | “12345678ก้”: OK → WARN → ALERT → INVALID → OK · ปลายทาง ERROR · รายการ QUEUED · ERROR → OK | 200 สี่ครั้ง · 400 · 409 ไม่มีประวัติเพิ่ม · ERROR แก้ได้และอัตรา NA → 100.0 | แก้เป็น WARN = 200 · แก้เป็น ALERT = 200 · แก้เป็น INVALID = 200 · แก้เป็น OK = 200 · ประวัติ 4 แถว = [OK>WARN,WARN>ALERT,ALERT>INVALID,INVALID>OK] · ปลายทาง ERROR = 400 · รายการ QUEUED = 409 · ไม่มีประวัติเพิ่ม = 4 · ประวัติ ERROR → OK = [ERROR>OK] · หลังแก้ ERROR = 1 1 0 0 0 0 100.0 none | 13/13 | **PASS** | 21:39:39 · 9.9 s | [GIF](../evidence/gif/TC-G8-2.gif) · [ผลดิบ](evidence/d4/results/TC-G8-2.json) |
| TC-G9-1 | ว่าง · INVALID 3 + ERROR 1 · OK 1 · WARN 1 · OK 1 + ALERT 1 พร้อมรายการค้าง 2 | total 0,4,1,1,2 · NA, NA, 100.0, 0.0, 50.0 · แดงสองชุดท้าย | ว่าง = 0 0 0 0 0 0 NA none · INVALID 3 + ERROR 1 = 4 0 0 0 3 1 NA none · OK 1 = 1 1 0 0 0 0 100.0 none · WARN 1 = 1 0 1 0 0 0 0.0 red · OK 1 + ALERT 1 = 2 1 0 1 0 0 50.0 red | 21/21 | **PASS** | 21:39:49 · 9.2 s | [GIF](../evidence/gif/TC-G9-1.gif) · [ผลดิบ](evidence/d4/results/TC-G9-1.json) |
| TC-G9-2 | OK/D = 63/71 · 71/80 · 79/89 · 188/209 ที่เหลือ WARN | 88.7 red · 88.8 red · 88.8 red · 90.0 none | 63/71 = 71 63 8 0 0 0 88.7 red · 71/80 = 80 71 9 0 0 0 88.8 red · 79/89 = 89 79 10 0 0 0 88.8 red · 188/209 = 209 188 21 0 0 0 90.0 none | 8/8 | **PASS** | 21:39:58 · 31.4 s | [GIF](../evidence/gif/TC-G9-2.gif) · [ผลดิบ](evidence/d4/results/TC-G9-2.json) |
| TC-G9-3 | OK, WARN, ALERT รับเวลา UTC 2026-12-22 16:59:59.999, 17:00:00.000, 17:00:00.001 | วันที่ 22 มี OK 1 (100.0 → แก้แล้ว WARN 0.0) · วันที่ 23 มี WARN 1 + ALERT 1 (0.0) | 22 ก่อนแก้ = 1 1 0 0 0 0 100.0 none · 22 U2 = 0 0 0 0 0 0 NA none · 23 ก่อนแก้ = 2 0 1 1 0 0 0.0 red · 22 หลังแก้ = 1 0 1 0 0 0 0.0 red · 23 หลังแก้ = 2 0 1 1 0 0 0.0 red · 23 U2 = 0 0 0 0 0 0 NA none | 8/8 | **PASS** | 21:40:29 · 5.3 s | [GIF](../evidence/gif/TC-G9-3.gif) · [ผลดิบ](evidence/d4/results/TC-G9-3.json) |
| TC-G10-1 | (OK,WARN) = (62,7) · (9,1) · (82,9) · (8,2) แล้วแก้ WARN 1 เป็น OK | 89.9 red · 90.0 none · 90.1 none · 80.0 red → 90.0 none total 10 | 62,7 = 69 62 7 0 0 0 89.9 red · 9,1 = 10 9 1 0 0 0 90.0 none · 82,9 = 91 82 9 0 0 0 90.1 none · 8,2 = 10 8 2 0 0 0 80.0 red · หลังแก้ = 10 9 1 0 0 0 90.0 none | 10/10 | **PASS** | 21:40:35 · 16.4 s | [GIF](../evidence/gif/TC-G10-1.gif) · [ผลดิบ](evidence/d4/results/TC-G10-1.json) |
| TC-G11-1 | วันไทย 2026-12-23: U1 OK 9 WARN 1 INVALID 5 ERROR 2 · U2 ว่าง · คลิกดาวน์โหลด | sitegate-report-2026-12-23.csv หัวและสองแถวตรงแผนและตรง DOM | ชื่อไฟล์ = sitegate-report-2026-12-23.csv · เนื้อหา CSV = [date,unit,total,ok,warn,alert,invalid,error,ok_rate,2026-12-23,U1,17,9,1,0,5,2,90.0,2026-12-23,U2,0,0,0,0,0,0,NA] | 6/6 | **PASS** | 21:40:51 · 4.9 s | [GIF](../evidence/gif/TC-G11-1.gif) · [ผลดิบ](evidence/d4/results/TC-G11-1.json) |

### กลุ่ม 5 · เส้นทางการตรวจและระบบสำรอง

| รหัส | อินพุต | ผลที่คาด | ผลจริง | จุดตรวจ | ผล | เวลา | หลักฐาน |
|---|---|---|---|---|---|---|---|
| TC-KEY-1 | POST /v1/detect ไม่มี Authorization · Bearer ผิด · ส่งผ่านเว็บ | 401 สองครั้ง ไม่ถึง upstream · ผ่านเว็บ 200 และ request ID กับ upstream ตรงแถวผล | ไม่มี Authorization = 401 · Bearer ผิด = 401 · ล็อกของคำขอที่ปฏิเสธ = [[401,-],[401,-]] · ล็อกตรงแถวผล = [[200,ef000dab07ce69dd217340d5731aaf39,127.0.0.1:8201]] | 6/6 | **PASS** | 21:40:56 · 4.5 s | [GIF](../evidence/gif/TC-KEY-1.gif) · [ผลดิบ](evidence/d4/results/TC-KEY-1.json) |
| TC-LB-1 | ปกติ 30 รูป | OK 30 ใน 60 s · pending 0 · upstream 8101 และ 8201 up count > 0 รวม 30 · request ID ตรงล็อกครั้งเดียว | OK ครบ = 30 · จบภายใน 60 s (วัดได้ 3.4 s) = true · telemetry-pending = 0 · data-state = [up,up] · data-count > 0 ทั้งคู่ (15, 15) = true · data-count รวม = 30 · บรรทัดในล็อก = 30 | 11/11 | **PASS** | 21:41:00 · 6.3 s | [GIF](../evidence/gif/TC-LB-1.gif) · [ผลดิบ](evidence/d4/results/TC-LB-1.json) |
| TC-FO-1 | stop mock-ai-1 · รอ 10 s · 20 รูป · start กลับ | 20/20 ไม่มี ERROR ตอบโดย 8101 · 8201 down, 8101 up · เปิดกลับแล้วทั้งคู่ตอบ | OK 20/20 = 20 · ปลายทางที่ตอบเป็น 8101 = 20 · สถานะระหว่างหยุด = [up,down] · หลังเปิดกลับ ทั้งคู่ตอบ = [127.0.0.1:8101,127.0.0.1:8201] · สถานะหลังเปิดกลับ = [up,up] | 9/9 | **PASS** | 21:41:07 · 34.3 s | [GIF](../evidence/gif/TC-FO-1.gif) · [ผลดิบ](evidence/d4/results/TC-FO-1.json) |

## 5. ระบบที่ทดสอบและหลักฐาน

- **ระบบ:** Compose `hw-40a-jfk4by` ของ B06 (web, db, nginx, mock-ai-0, mock-ai-1) · AI_MODE, BUG_MODE, ENABLE_TEST_API, STUDENT_TAG = `mock`, `0`, `1`, `hw-40a-jfk4by` · Playwright 1.66.1 · Chromium headless 960×600
- **ล็อกการรัน:** [playwright.log](evidence/d4/playwright.log)
- **ป้ายบนหน้าเว็บ:** `hw-40a-jfk4by · AI_MODE=mock · commit unknown · 2026-12-23T14:36:19.781Z`
- **SHA-256 ของโค้ดใน container:** `lib/rules.js` efb1d623e55d · `dispatcher/index.js` c107e41a4487 · `lib/api.js` 5e6f4b41a7f6
- **GIF:** 50 ไฟล์ รวม 12.9 MB · ทุกไฟล์ 10 fps กว้าง 960 px · ยาวสุด 15.2 s · ใหญ่สุด 0.70 MB (เพดาน 20 s และ 3 MB) ตรวจโดยถอดรหัสทุกไฟล์ด้วย Chromium ผลอยู่ใน [gif-check.json](evidence/d4/gif-check.json)
- **อ่าน GIF อย่างไร:** ฉากก่อนหน้าเป็นหน้าเว็บจริง ตัดช่วงรอออก ฉากสุดท้ายพื้นเข้มเป็นตารางที่สคริปต์สร้างจากผลตรวจ ไม่ใช่หน้าของเว็บ

**รันซ้ำ** ใน `hw/test/e2e` (ต้องมี Docker และ Node 22)

```bash
npm ci && npx playwright install chromium
npx playwright test          # เปิด Compose เอง แล้วรัน 50 ข้อ
node make-gif.mjs && node verify-gif.mjs && node make-report.mjs
```

ชุดทดสอบล้างฐานจำลองก่อนทุกข้อ และ TC-FO-1 หยุด `mock-ai-1` ชั่วคราว ห้ามรันกับฐานจริงหรือโหมด gpu สำหรับ D5 ให้เปิดเว็บด้วย `BUG_MODE=1` แล้วตั้ง `E2E_OUT`, `E2E_GIF_DIR` และ `E2E_RAW` ไปที่อื่น เพื่อไม่ให้ทับหลักฐาน D4
