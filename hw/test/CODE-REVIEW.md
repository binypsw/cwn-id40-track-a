# CODE-REVIEW · SiteGate (B09)

tag `hw-40a-jfk4by` · ผู้สอบ 40 · แทร็ก A ข้อ 7 · 23 ธ.ค. 2569 เวลาไทย · ตรวจแล้ว 30 รอบ · Codex (cyolo1) ตรวจรอบ 2, 4, 6, 8, 10 และ 12 รอบอื่นเป็น Claude (รายชื่อในส่วนที่ 7)

## 0. สถานะล่าสุด (รอบ 31 · B14)

B14 (Claude · yolo1) ใช้ patch ในส่วนที่ 4 กับไฟล์จริงแล้ว เมื่อ 23 ธ.ค. 2569 เวลา 21:35 น. ส่วนที่ 1–7 ด้านล่างเป็นบันทึกก่อนแก้ จึงยังเขียนว่า "เปิด"

| รหัส | สถานะ | หลักฐานกับไฟล์จริง |
|---|---|---|
| CR-01, CR-02, CR-04, CR-08, CR-09 | แก้แล้ว | SHA-256 ขึ้นต้น `c107e41a4487` และ `5e6f4b41a7f6` ตรงตามที่กำหนด · [ทดสอบถดถอย 10/10](evidence/b14/cr-regression.json) · unit test 35/35 · V9 ผ่านใน TC-G4-1 |
| CR-03 | แก้แล้ว | มี `hw/app/.env.example` และ 3 คำสั่งเปิดระบบผ่าน ([ล็อก](evidence/b14/boot.log)) |
| CR-06 | แก้แล้ว | มี `hw/docs/BUGS-SECRET.md` (เขียนย้อนหลังหลัง D5) |
| CR-07 | แก้แล้ว | `DESIGN.md` SHA-256 ขึ้นต้น `86b15b1e466b` |
| CR-05 | ยอมรับได้ ไม่แก้ | — |

**ยังไม่ APPROVED ตามเกณฑ์ B09** เพราะเกณฑ์ให้ Codex ตรวจโค้ดจริงหลังแก้ และรอบนี้ไม่มี Codex ตรวจ

## 1. ผลสรุป

**ยังไม่ APPROVED · รอบ 30 (Claude · yolo1)** ผล CHANGES ของ Codex รอบ 12 ยังมีผล เพราะโค้ดจริงยังไม่ได้ใช้ patch และไฟล์ของ CR-03 กับ CR-06 ยังไม่มี รอบ 30 อ่าน `rules.js` และ `dispatcher/index.js` ซ้ำแล้วไม่มีข้อพบใหม่ และ `git apply --check` ผ่านกับไฟล์จริงทั้ง 3 ไฟล์

รอบ 13 ทดสอบ dispatcher จริงบน PostgreSQL 16 แล้วพบว่าโค้ดปัจจุบันยังผิด CR-01, CR-04, CR-08, CR-09 ส่วนสำเนาที่ใช้ patch ผ่านทุกกรณีที่ทดสอบ หลักฐานอยู่ในส่วนที่ 7

รอบ 13 ยังเพิ่มเงื่อนไขโหมด gpu ของ CR-02 ลงใน patch ของ DESIGN ตามที่ Codex แจ้งในรอบ 12

patch ในส่วนที่ 4 ปิด CR-01, CR-02, CR-04, CR-08 และ CR-09 บนสำเนาของโค้ด รอบ 7 ทดสอบเพิ่มแล้วว่า failover (V15, V16) และ timeout 60 วินาทีจริงยังทำงานถูกต้องกับ patch ฉบับนี้

| ส่วน | ผล |
|---|---|
| `lib/rules.js` (R1–R4 · G1–G12) | ไม่พบข้อผิด ค่าขอบตรง REQUIREMENTS และ DESIGN ไม่ต้องแก้ |
| `dispatcher/index.js` (G4 · G5 · race) | ไม่พบการส่งครั้งที่ 4 ยังเปิด CR-01, CR-04, CR-08 และ CR-09 |
| API · สิทธิ์ · รายงาน | ไม่พบข้อผิดใน G6 G8 G9 G11 G12 |
| การตั้งค่าและไฟล์ประกอบ | ต้องแก้ CR-02 (อยู่ใน patch) และเพิ่มไฟล์ของ CR-03 กับ CR-06 |

**สิ่งที่ต้องทำก่อนปิดงาน**

1. B05 ใช้ patch ในส่วนที่ 4 (ปิด CR-01, CR-02, CR-04, CR-08, CR-09) แล้วตรวจ SHA-256
2. สร้าง `hw/app/.env.example` ตามเนื้อหาใน CR-03 (หัวหน้าทีมมอบหมาย) และให้ B03 สร้าง `hw/docs/BUGS-SECRET.md` (CR-06) ซึ่งอยู่ในเกณฑ์เสร็จของ B03 แล้ว
3. B02 ใช้ patch ของ DESIGN ท้ายส่วนที่ 4 (ปิด CR-07 และส่วนเอกสารของ CR-01, CR-02, CR-08, CR-09)
4. Codex ตรวจโค้ดจริงหลังแก้ แล้วบันทึกผลในส่วนที่ 7 (ข้อ 1–3 ต้องเสร็จก่อน ไม่เช่นนั้นผลตรวจจะเป็น CHANGES เหมือนเดิม)

**ลำดับงาน (อัปเดตรอบ 30):** B14 เป็นบล็อกที่ prompt อนุญาตให้แก้ไฟล์ของบล็อกอื่น แต่ต้องรอ B13 จึงควรให้หัวหน้าทีมสั่งแก้ข้อ 1–3 หลัง B12 รอบนี้จบและก่อนเริ่ม B13 แล้วรัน B12 ซ้ำกับโค้ดที่แก้แล้ว

- **B12 กำลังทดสอบกับโค้ดที่ยังไม่แก้:** ชุดคอนเทนเนอร์ `hw-40a-jfk4by-*` เปิดอยู่ขณะตรวจรอบ 30 (B12 เริ่มใหม่เวลา 21:14 น.) จึงไม่ควรใช้ patch ระหว่างนี้ ผลใน TEST-REPORT.md รอบนี้จะเป็นของโค้ดที่ยังมี CR-01, CR-02, CR-04, CR-08, CR-09
- **ผู้ตรวจของ B09 ใน `graph.json` ยังเป็น `yolo`** แต่เกณฑ์เสร็จระบุ Codex ต้องเปลี่ยนเป็น `cyolo` หรือให้ผู้ใช้ปรับเกณฑ์ ส่วนการเรียกตรวจบัญชีจริงเวลา 21:16 น. (`cyolo.py check`) พบว่า cyolo1 โควตาหมด และ cyolo2–5 ไม่ได้ล็อกอิน จึงยังไม่มีบัญชี Codex ที่ตรวจได้

**คำสั่งแก้ข้อ 1, 3 และส่วน `.env.example` ของข้อ 2** สำหรับผู้ที่ได้รับอนุญาตให้แก้ไฟล์เหล่านี้ ใช้ได้ครั้งเดียวกับโค้ดปัจจุบัน

```bash
cd /workspace/plans/trackA/app
awk '/^```diff$/{f=1;next} /^```$/{f=0} f' hw/test/CODE-REVIEW.md | git apply -
awk '/^```dotenv$/{f=1;next} /^```$/{f=0} f' hw/test/CODE-REVIEW.md > hw/app/.env.example
sha256sum hw/app/web/dispatcher/index.js hw/app/web/lib/api.js hw/docs/DESIGN.md  # c107e41a4487 · 5e6f4b41a7f6 · 86b15b1e466b
(cd hw/app/web && node --test lib/rules.js lib/upstream.test.js)                  # 35/35
```

หลังแก้ต้อง build เว็บใหม่ แล้วทดสอบ CR-01, CR-02, CR-04, CR-08, CR-09 และ V9 ตามตารางรอบ 5 ในส่วนที่ 4 กับไฟล์จริง เพราะ unit test 35 ข้อไม่ครอบคลุมข้อพบเหล่านี้

## 2. ข้อพบ

| รหัส | ความรุนแรง | ที่ | ข้อพบ | ผู้แก้ | สถานะ |
|---|---|---|---|---|---|
| CR-03 | สูง | `hw/app/.env.example` | ไฟล์ไม่มีอยู่ คำสั่ง `cp .env.example .env` ในขั้นเปิดระบบของผู้สอนจึงล้มเหลว | ยังไม่มีเจ้าของ (หัวหน้าทีมมอบหมาย) | เปิด · มีเนื้อหาพร้อมใช้ |
| CR-01 | กลาง | `hw/app/web/dispatcher/index.js:25` | ถ้าแถวเก่าสุดถูกล็อก Dispatcher ข้ามไปหยิบแถวถัดไป ผิดลำดับ "เรียงตามเวลาที่รับ" ของ G4 | B05 | เปิด · patch ผ่านทดสอบ |
| CR-08 | กลาง | `hw/app/web/dispatcher/index.js:28–32` | การหยิบรายการที่คืนคิวเปลี่ยนตัวนับ 4 ต่อ 1 จึงมีด่วน 5 รายการติดตาม `data-seq` ขณะมีปกติรออยู่ | B05 (โค้ด) · B02 (DESIGN 5.3) | เปิด · patch ผ่านทดสอบ |
| CR-09 | กลาง | `web/app/api/batches/route.js:16–32` และ `dispatcher/index.js:25–26` | เมื่อสองไซต์ส่งชุดด่วนพร้อมกัน ลำดับ id อาจสลับกับเวลารับของชุด แม้ทั้งสองชุดเข้าคิวครบแล้ว | B05 · B02 (DESIGN 5.1, 5.3) | เปิด · patch ผ่านทดสอบ |
| CR-02 | กลาง | `hw/app/web/lib/api.js:41` · ค่าเริ่มต้นใน `docker-compose.yml` | API ทดสอบเปิดในโหมด gpu ใครที่เข้าถึงพอร์ตเว็บได้ก็ลบข้อมูลจริงได้ด้วย key ที่อยู่ในโจทย์ | B05 | เปิด · patch ผ่านทดสอบ |
| CR-06 | กลาง | `hw/docs/BUGS-SECRET.md` | ไฟล์ไม่มีอยู่ (งาน A4) | B03 (เกณฑ์เสร็จระบุไฟล์นี้ แต่ prompt ให้เขียนเฉพาะ `TEST-DATA.md` จึงต้องสั่งงานใหม่) | เปิด |
| CR-04 | ต่ำ | `hw/app/web/dispatcher/index.js:112` | ถ้าคำตอบมีข้อมูลที่ PostgreSQL ไม่รับ รายการค้าง `PROCESSING` จน lease 75 วินาทีหมด | B05 | เปิด · patch ผ่านทดสอบ |
| CR-07 | ต่ำ | `hw/docs/DESIGN.md` | เอกสารเรียก `rules.ts` แต่ไฟล์จริงคือ `rules.js` (บรรทัด 34, 51, 785, 947) | B02 | เปิด · มี patch พร้อมใช้ |
| CR-05 | ต่ำ | `hw/app/web/dispatcher/index.js:74` | ถ้า lease หมดขณะผู้ส่งเดิมยังทำงาน ตาราง `attempts` อาจขาดแถวของครั้งนั้น | — | ยอมรับได้ ไม่แก้ |

## 3. รายละเอียดและวิธีแก้

### CR-01 · แถวที่ถูกล็อกทำให้ลำดับในกลุ่มสลับ

`ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED` ข้ามไปแถวที่สองเมื่อแถวแรกถูกล็อก ขัดกับ BR-G4 และคอมเมนต์บรรทัด 16–17 ตัวอย่าง SQL ใน DESIGN 5.3 มีปัญหาเดียวกัน

- **เกิดได้เมื่อใด:** `POST /api/items/{id}/override` ล็อกแถวก่อนตรวจสถานะ การเรียกกับรายการ `QUEUED` จึงล็อกแถวไว้ชั่วครู่ (อ่านจากโค้ด ยังไม่ได้ทำให้เกิดผ่าน API) โอกาสเกิดต่ำ
- **วิธีแก้:** เลือก id เก่าสุดก่อน แล้วล็อกเฉพาะ id นั้น ถ้าถูกล็อกอยู่ให้รอรอบถัดไป

### CR-02 · API ทดสอบเปิดในโหมด gpu

- **ตัวลดความเสี่ยง:** compose ผูกพอร์ตเว็บไว้ที่ `127.0.0.1` เท่านั้น
- **วิธีแก้:** `requireTestKey()` ตอบ 404 เสมอเมื่อ `AI_MODE=gpu` จึงไม่ต้องพึ่งการตั้ง `ENABLE_TEST_API=0` เอง ชุดทดสอบของผู้สอนใช้โหมดจำลองจึงไม่กระทบ

### CR-03 · ขาด `.env.example`

เนื้อหาตาม DESIGN 1.2 และโจทย์กลาง ไม่มี key จริง ตรวจด้วย `docker compose config` แล้วได้ผลเท่ากับค่าเริ่มต้นของ compose ทุกบรรทัด

```dotenv
AI_MODE=mock
AI_BASE_URL=http://nginx:8080
AI_API_KEY=mock-key-not-secret
AI_TIMEOUT_MS=60000
DISPATCH_CONCURRENCY=4
ENABLE_TEST_API=1
TEST_KEY=hw-test-key
BUG_MODE=0
MOCK_DELAY_MS=200
STUDENT_TAG=hw-40a-jfk4by
POSTGRES_USER=sitegate
POSTGRES_PASSWORD=sitegate-dev
POSTGRES_DB=sitegate
DATABASE_URL=postgres://sitegate:sitegate-dev@db:5432/sitegate
GIT_COMMIT=
VAST_INSTANCE_ID=
SEED_PASSWORD=
```

### CR-04 · บันทึกผลไม่ได้แล้วรายการค้าง

เกิดได้ 3 ทางเมื่อ upstream ตอบ 200: `raw` มี `\u0000` (รหัส 22P05) · `raw` มี surrogate เดี่ยว เช่น `\ud800` (22P02) · body ไม่ใช่ JSON และมีไบต์ NUL ซึ่งติดไปใน `last_error` (22021)

- **วิธีแก้:** เมื่อ PostgreSQL ปฏิเสธข้อมูล (รหัสกลุ่ม 22) transaction ถูก rollback แน่นอน จึงบันทึกครั้งเดิมซ้ำโดยตัดข้อความจาก upstream ออก และใช้เงื่อนไขสถานะกับเลขครั้งเดิมของ `record()` ไม่มีการส่ง HTTP ซ้ำด้วยเลขเดิม
- **ฐานข้อมูลหลุดการเชื่อมต่อ:** ไม่ทราบว่า commit สำเร็จหรือไม่ จึงปล่อยให้ lease จัดการเหมือนเดิม
- **จุดที่ต่างจากข้อเสนอรอบ 2:** รอบ 2 เสนอให้นับเป็นครั้งที่ล้มเหลว แต่ถ้าตอบ 200 ทันเวลาและ `answer` ถูกต้อง BR-G5 ถือว่าสำเร็จ patch จึงเก็บสถานะตาม `answer` และแทน `raw` ด้วยหมายเหตุ ส่วนกรณี `answer` ใช้ไม่ได้ยังนับเป็นล้มเหลว 1 ครั้ง

### CR-05 · ประวัติ `attempts` ขาดแถว

บังคับ lease ให้หมดขณะผู้ส่งเดิมยังรอคำตอบ: ส่งจริง 3 ครั้ง สถานะ `ERROR` ถูกต้อง แต่ตารางมีเฉพาะแถว 2 และ 3 ไม่กระทบ `data-attempts` เกิดยากเพราะ timeout 60 วินาทีสั้นกว่า lease 75 วินาที

### CR-08 · การหยิบซ้ำเปลี่ยนตัวนับของการหยิบครั้งแรก

BR-G4 วัดจาก `data-seq` ซึ่งได้ตอนหยิบครั้งแรก แต่โค้ดและ DESIGN 5.3 นับทุกการหยิบ ถ้า N1 (seq 1) ถูกคืนคิวแล้วหยิบซ้ำหลัง U4 ตัวนับจะกลับเป็น 0 ทำให้ U5 ได้ seq ก่อน N2 ที่รออยู่

- **วิธีแก้:** เปลี่ยน `last_seq` และ `urgent_streak` เฉพาะเมื่อแจก seq ใหม่
- **ข้อความที่ B02 ควรแก้ใน DESIGN 5.3:** "`urgent_streak` = จำนวนรายการด่วนที่**ได้ `seq` ใหม่**ติดกันล่าสุด · การหยิบรายการที่คืนคิว (มี `seq` แล้ว) ไม่เปลี่ยน `last_seq` และ `urgent_streak`" พร้อมปรับ SQL ให้ตรงกับ patch

### CR-09 · รายการของชุดด่วนที่รับทีหลังแทรกระหว่างรูปในชุดแรกได้

BR-G4 ให้เรียงตามเวลารับในกลุ่มเดียวกัน DESIGN §5.1 สมมติว่า `items.id` แทนเวลารับได้ แต่ `batches.received_at` มาจาก `now()` ครั้งเดียวต่อชุด ส่วน `items.id` มาจาก bigserial ตอนเพิ่มแต่ละรูป ชุดด่วนข้ามล็อก 6006 และรอเขียน blob ระหว่างรูปได้

ทดสอบโดยหยุดการหยิบ ให้ U1 ส่ง A1 กับ A2 แล้วพักระหว่างเขียน blob ของ A1 ให้ U2 ส่ง B1 จนจบ จากนั้นให้ U1 ทำต่อจนทั้งสองชุดพร้อมในคิว ลำดับ id คือ A1, B1, A2 ทั้งที่ A1 กับ A2 มีเวลารับเดียวกันและมาก่อน B1 ผลจากการจำลอง handler อยู่ในส่วนที่ 7

- **วิธีแก้ (อยู่ใน patch แล้ว):** เลือกแถวแรกของกลุ่มด้วย `ORDER BY received_at, batch_id, id LIMIT 1` แล้วล็อกเฉพาะแถวนั้น รอบ 4 เสนอ `received_at, id` รอบ 5 เพิ่ม `batch_id` เพื่อไม่ให้รูปของสองชุดปนกันเมื่อเวลารับเท่ากันพอดี
- **ขอบเขต:** ลำดับนี้ใช้กับชุดที่ commit แล้ว ถ้า Dispatcher ทำงานอยู่และชุดที่เริ่มก่อนยัง commit ไม่เสร็จ ชุดที่ commit ก่อนจะถูกหยิบก่อน เพราะอีกชุดยังไม่อยู่ในคิว
- **ข้อความที่ B02 ควรแก้ใน DESIGN 5.1 และ 5.3:** "ลำดับภายในกลุ่ม = `received_at`, `batch_id`, `id`" แทน "`items.id`" และ "id น้อยสุด" พร้อมปรับ SQL ให้ตรงกับ patch

## 4. Patch สำหรับ B05

บันทึกเนื้อหาในกรอบเป็นไฟล์ `.patch` แล้วรันจาก `/workspace/plans/trackA/app` ด้วย `git apply ไฟล์.patch` (เครื่องนี้ไม่มีคำสั่ง `patch`) ใช้กับไฟล์ฉบับ SHA-256 ขึ้นต้น `51bff68d2ff6` (`dispatcher/index.js`) และ `e72ffbf31605` (`lib/api.js`) หลังแก้ต้องได้ `c107e41a4487` และ `5e6f4b41a7f6` patch นี้ใช้แทนฉบับรอบ 3 (`6ce588d6ef7d`)

```diff
--- a/hw/app/web/dispatcher/index.js
+++ b/hw/app/web/dispatcher/index.js
@@ -23,13 +23,20 @@ const pick = () => tx(async db => {
   const urgent = chooseUrgent(has.urgent, has.normal, state.urgent_streak, state.paused);
   if (urgent === null) return null;
   const { rows: [item] } = await db.query(`SELECT id, seq, attempts, filename FROM items
-    WHERE status = 'QUEUED' AND urgent = $1 ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`, [urgent]);
+    WHERE status = 'QUEUED'
+      AND id = (SELECT id FROM items WHERE status = 'QUEUED' AND urgent = $1
+        ORDER BY received_at, batch_id, id LIMIT 1)
+    FOR UPDATE SKIP LOCKED`, [urgent]);
   if (!item) return null;
-  const seq = item.seq ?? state.last_seq + 1; // a requeued item keeps its first number
+  // A requeued item keeps its first number, so it must not move the 4:1 counter:
+  // G4 is measured on data-seq, i.e. on first picks only.
+  const fresh = item.seq === null;
+  const seq = fresh ? state.last_seq + 1 : item.seq;
+  const streak = urgent ? state.urgent_streak + 1 : 0;
   await db.query(`UPDATE items SET status = 'PROCESSING', seq = $2, picked_at = now(), lease_until = ${LEASE}
     WHERE id = $1`, [item.id, seq]);
   await db.query(`UPDATE dispatcher_state SET last_seq = $1, urgent_streak = $2, updated_at = now() WHERE id = 1`,
-    [Math.max(state.last_seq, seq), urgent ? state.urgent_streak + 1 : 0]);
+    [fresh ? seq : state.last_seq, fresh ? streak : state.urgent_streak]);
   return item;
 });
 
@@ -101,6 +108,25 @@ const record = (item, attempt, result) => tx(async db => {
   return status === 'PROCESSING';
 });
 
+// PostgreSQL rejected the values (class 22, e.g. \u0000 in raw), so the first
+// transaction surely rolled back. Store the same attempt again without the
+// upstream's text; a valid answer stays valid (G5). Other errors, such as a lost
+// connection, may hide a finished COMMIT: leave those to the lease.
+async function recordSafely(item, attempt, result) {
+  try {
+    return await record(item, attempt, result);
+  } catch (error) {
+    if (!/^22/.test(error.code ?? '')) throw error;
+    console.error(`[dispatcher] item ${item.id} attempt ${attempt}: unstorable response (${error.code})`);
+    const note = `unstorable response (${error.code})`;
+    return record(item, attempt, {
+      ...result,
+      body: result.body && { answer: result.body.answer, raw: { dropped: note } },
+      error: result.error && note,
+    });
+  }
+}
+
 async function handle(item) {
   const { rows: [blob] } = await query('SELECT data, mime FROM item_blobs WHERE item_id = $1', [item.id]);
   if (!blob) return; // reset
@@ -109,7 +135,7 @@ async function handle(item) {
     const claimed = await query(`UPDATE items SET attempts = $2, lease_until = ${LEASE}
       WHERE id = $1 AND status = 'PROCESSING' AND attempts = $2 - 1`, [item.id, attempt]);
     if (!claimed.rowCount) return;
-    if (!await record(item, attempt, await send(item, blob, attempt))) return;
+    if (!await recordSafely(item, attempt, await send(item, blob, attempt))) return;
     await sleep(300 * attempt);
   }
 }
--- a/hw/app/web/lib/api.js
+++ b/hw/app/web/lib/api.js
@@ -38,7 +38,8 @@ export function route(action, handler) {
 }
 
 export function requireTestKey(request) {
-  if (process.env.ENABLE_TEST_API !== '1') {
+  // reset deletes everything: never expose it next to real data.
+  if (process.env.ENABLE_TEST_API !== '1' || process.env.AI_MODE === 'gpu') {
     throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'ไม่พบ API นี้' });
   }
   const expected = Buffer.from(process.env.TEST_KEY ?? '');
```

### ผลทดสอบ patch ฉบับปัจจุบัน (รอบ 5)

build สำเนาโค้ดเดิมและสำเนาที่ใช้ patch แล้วรันแยกกัน ทั้งสองชุดใช้ `docker-compose.yml` ของ B06 (ปิดเฉพาะการเปิดพอร์ตออกนอกเครื่อง)

| เรื่อง | การทดสอบ | ฉบับเดิม | หลังแก้ |
|---|---|---|---|
| CR-09 | ผ่าน API: staff1 ส่งชุดด่วน A1 A2 โดยใช้ trigger หน่วงการเขียน blob ของ A1 ไว้ 1.5 วินาที ระหว่างนั้น staff2 ส่ง B1 (ลำดับ id คือ A1 B1 A2) | `A1 B1 A2` | `A1 A2 B1` |
| CR-01 | ล็อก `k0` ไว้ 1.2 วินาทีแล้วปล่อย | หยิบ 2 รายการระหว่างล็อก · `k1 k2 k0` | ไม่หยิบระหว่างล็อก · `k0 k1 k2` |
| CR-08 | คืนคิว N1 (seq 1) ด้วย SQL แล้วเปิด Dispatcher ขณะมี U1–U5 และ N2 รอ | `N1 U1 U2 U3 U4 U5 N2` | `N1 U1 U2 U3 U4 N2 U5` |
| CR-04 | `raw` มี `\u0000` · `raw` มี `\ud800` · body เสียที่มีไบต์ NUL (ตรวจหลัง 4 วินาที) | ค้าง `PROCESSING` ทั้ง 3 รายการ | `OK` ครั้งที่ 1 · `OK` ครั้งที่ 1 · `ERROR` ครั้งที่ 3 |
| CR-02 | `AI_MODE=gpu` และ `ENABLE_TEST_API=1` | pause 200 · reset 200 | 404 · 404 |
| สุ่ม `kill -9` | 50 รายการจาก 6 ชุดที่ id สลับกัน · kill 6 ครั้ง · 4 รอบ | ด่วนติดกันสูงสุด 5–10 · ลำดับในกลุ่มผิดทุกรอบ | ด่วนติดกันสูงสุด 4 · ลำดับในกลุ่มถูก · seq 1–50 ครบ · ไม่มีครั้งที่ 4 ทุกรอบ |
| V9 | ปกติ 10 แล้วด่วน 5 + 5 | `UUUUNUUUUNUUNNNNNNNN` | เหมือนเดิม |
| V10 | `fail2` · `poison` · ปกติ | `WARN` 3 · `ERROR` 3 · `ALERT` 1 | เหมือนเดิม |
| V11 | ค้างครบ 200 · รายการที่ 201 · ชุดด่วน 5 | 201 · 429 (`Retry-After: 60`) · 201 | เหมือนเดิม |
| Unit test | `node --test lib/rules.js lib/upstream.test.js` | 35/35 | 35/35 |

### ผลทดสอบเพิ่มของ patch ฉบับปัจจุบัน (รอบ 7)

ประกอบ patch จากส่วนที่ 4 กับโค้ดจริงในหน่วยความจำ ได้ SHA-256 ขึ้นต้น `c107e41a4487` และ `5e6f4b41a7f6` ตรงตามที่ระบุ แล้ว build และรันด้วย NGINX กับ mock จาก `docker-compose.yml` ของ B06 (ไม่เปิดพอร์ต ไม่ mount โฟลเดอร์จริง) รอบนี้ทดสอบเฉพาะฉบับหลังแก้

| เรื่อง | การทดสอบ | ผล |
|---|---|---|
| V9 | ปกติ 10 แล้วด่วน 5 + 5 | `UUUUNUUUUNUUNNNNNNNN` |
| V15 | ส่ง 30 รายการ | `OK` 30 · upstream `up` ทั้งคู่ 15 กับ 15 |
| V16 | หยุด `mock-ai-1` รอ 10 วินาที แล้วส่ง 20 รายการ | `OK` 20 · ทุกรายการส่งครั้งเดียว · 1 รายการมี `X-Upstream` 2 ที่อยู่ (NGINX สลับตัวในคำขอเดียวกัน) · telemetry `up` กับ `down` |
| หลัง failover | เปิด `mock-ai-1` กลับ รอ 11 วินาที แล้วส่ง 30 รายการ | `OK` 30 · upstream `up` ทั้งคู่ 16 กับ 14 |
| AI ล่มกลางคัน | ส่ง 30 รายการ แล้ว `docker kill mock-ai-1` หลังส่งประมาณ 0.8 วินาที | `OK` 30 · ทุกรายการส่งครั้งเดียว · 1 รายการสลับตัวในคำขอเดียวกัน |
| Timeout จริง (G5) | mock หน่วงคำตอบ 65 วินาที ส่ง 1 รายการ | ส่ง 3 ครั้ง ถูกตัดที่ 60.0 วินาทีทุกครั้ง (60,009 · 60,003 · 60,002 ms) แล้วเป็น `ERROR` ครั้งที่ 3 · `attempts` ครบ 3 แถว · log ของ NGINX มี 3 คำขอ ไม่มีครั้งที่ 4 · lease ไม่หมดก่อน |

**ยังไม่ได้ทดสอบกับ patch ฉบับนี้:** หน้าเว็บผ่านเบราว์เซอร์ · GPU จริง · ฐานข้อมูลหลุดระหว่าง commit

### ผลทดสอบ patch ฉบับรอบ 3 (ก่อนเพิ่ม CR-09)

ทุกแถวในตารางแรกรันกับ `dispatcher/index.js` จริงทั้งฉบับเดิมและฉบับแก้ บน PostgreSQL 16 กับ AI จำลองของงานนี้

| เรื่อง | การทดสอบ | ฉบับเดิม | หลังแก้ |
|---|---|---|---|
| CR-01 | ล็อก `k0` ไว้ 2 วินาทีแล้วปล่อย | `k1 k2 k0` | ไม่หยิบระหว่างล็อก แล้วได้ `k0 k1 k2` |
| CR-08 ปกติคืนคิว | `kill -9` ขณะส่ง N1 แล้วให้ lease หมดระหว่างส่ง U4 | `N1 U1 U2 U3 U4 U5 N2` | `N1 U1 U2 U3 U4 N2 U5` |
| CR-08 ด่วนคืนคิว | `kill -9` ขณะส่ง U1 | `U1 U2 U3 N1 U4 U5 U6 N2` | `U1 U2 U3 U4 N1 U5 U6 N2` |
| CR-04 `answer` ถูกต้อง | `raw` มี `\u0000` หรือ `\ud800` | ค้าง `PROCESSING` ครั้งที่ 1 | `OK` ครั้งที่ 1 · `attempts` 1 แถว |
| CR-04 body เสีย | ไบต์ NUL นำหน้า ไม่ใช่ JSON | ค้าง `PROCESSING` ครั้งที่ 1 | `ERROR` ครั้งที่ 3 · `attempts` 3 แถว |
| V9 | ปกติ 10 แล้วด่วน 10 | `UUUUNUUUUNUUNNNNNNNN` | เหมือนเดิม |
| V10 | `fail2` · `poison` · ปกติ | `OK` 3 · `ERROR` 3 · `OK` 1 | เหมือนเดิม |
| ไม่มีครั้งที่ 4 | `kill -9` กลางการส่งซ้ำ ๆ จนครบโควตา | ส่ง 1, 2, 3 แล้ว `ERROR` | เหมือนเดิม |
| สุ่ม `kill -9` | 60 รายการ · kill 6 ครั้ง · 6 รอบ | ด่วนติดกันเกิน 4 ทุกรอบ | ไม่เกิน 4 ทุกรอบ · seq 1–60 ครบ · ลำดับในกลุ่มถูก · ส่งสูงสุด 3 ครั้ง |
| Unit test | `node --test lib/rules.js lib/upstream.test.js` | 35/35 | 35/35 |

ตารางนี้รันผ่านเว็บที่ build ใหม่ ส่วน V9–V16 ใช้ NGINX และ mock ของ B06 จาก `docker-compose.yml` จริง (ปิดเฉพาะพอร์ตและ mount ออกนอกเครื่อง)

| เรื่อง | ผล |
|---|---|
| CR-02 `AI_MODE=gpu` และ `ENABLE_TEST_API=1` | ฉบับเดิม: pause 200 · reset 200 · เหลือ 0 จาก 3 รายการ · หลังแก้: 404 · 404 · ข้อมูลอยู่ครบ 3 รายการ |
| V9 | `UUUUNUUUUNUUNNNNNNNN` |
| V10 | `fail2` เป็น `OK` ครั้งที่ 3 · `poison` เป็น `ERROR` ครั้งที่ 3 · อีกรายการได้ผลปกติ |
| V11 | ค้างครบ 200 ได้ 201 · รายการที่ 201 ได้ 429 `Retry-After: 60` · ชุดด่วนได้ 201 |
| V15 | 30 รายการ `OK` ทั้งหมด · upstream `up` ทั้งคู่ 15 กับ 15 |
| V16 | หยุด `mock-ai-1` แล้วรอ 10 วินาที ส่ง 20 รายการได้ `OK` ครบ ทุกตัวส่งครั้งเดียว |

**ไม่ได้ทดสอบในรอบ 3:** หน้าเว็บผ่านเบราว์เซอร์ · GPU จริง · timeout 60 วินาทีจริง (ทดสอบเพิ่มในรอบ 7) · ฐานข้อมูลหลุดระหว่าง commit

### Patch สำหรับ B02 · `hw/docs/DESIGN.md` (รอบ 9 · แก้เพิ่มรอบ 13)

แก้ §5.1, §5.3, §5.4 และ §12 ข้อ 2 รวมถึงเงื่อนไขปิด API ทดสอบในโหมด gpu 2 จุด (บรรทัดเดิม 777, 960) ให้ตรงกับ patch ของโค้ด และเปลี่ยน `rules.ts` เป็น `rules.js` ทั้งไฟล์ วิธีใช้เหมือน patch ของ B05 ใช้กับไฟล์ฉบับ SHA-256 ขึ้นต้น `37730c2845bc` หลังแก้ต้องได้ `86b15b1e466b` (ใช้แทนฉบับรอบ 9 ซึ่งได้ `a390ece52d17`) ตรวจด้วย `git apply --check` ผ่านแล้ว แต่ยังไม่ได้ใช้กับไฟล์จริง ควรใช้พร้อมกับ patch ของ B05 เพื่อให้เอกสารตรงกับโค้ด

```diff
--- a/hw/docs/DESIGN.md
+++ b/hw/docs/DESIGN.md
@@ -33,3 +33,3 @@
 | D6 | **G6 ตรวจและ insert ใน transaction เดียว** ภายใต้ `pg_advisory_xact_lock` | 2 ไซต์ส่งพร้อมกันต้องไม่ทำให้คิวปกติเกิน 200 | BR-G6 · NFR-08 |
-| D7 | **กติกา R1–R4 · G7 คิดในเว็บ** (`web/lib/rules.ts` ไฟล์เดียว ใช้ทั้ง mock และ gpu) · ฝั่ง GPU ส่งกลับ `raw` + `answer` เท่านั้น | ตามโจทย์กลาง · BUG_MODE ใส่ที่จุดเดียว | FR-09 · FR-20 |
+| D7 | **กติกา R1–R4 · G7 คิดในเว็บ** (`web/lib/rules.js` ไฟล์เดียว ใช้ทั้ง mock และ gpu) · ฝั่ง GPU ส่งกลับ `raw` + `answer` เท่านั้น | ตามโจทย์กลาง · BUG_MODE ใส่ที่จุดเดียว | FR-09 · FR-20 |
 | D8 | **ตัวเลขทุกตัวเทียบด้วยจำนวนเต็ม** (R3 · G6 · G9 · G10) · วันของรายงานคิดใน SQL ด้วย `'Asia/Bangkok'` | ไม่มี floating error · ไม่ขึ้นกับ TZ ของ container | NFR-10 |
@@ -50,3 +50,3 @@ flowchart LR
             API["Route Handlers /api/*<br/>ตรวจสิทธิ์ G12 · ตรวจชุด G1 G2 G3 G6<br/>แก้ผล G8 · รายงาน G9 G10 G11"]
-            RULES["lib/rules.ts<br/>R1-R4 + G7 · BUG_MODE hook"]
+            RULES["lib/rules.js<br/>R1-R4 + G7 · BUG_MODE hook"]
             DISP["Dispatcher process<br/>pick ตาม G4 · ส่ง HTTP · ลองซ้ำ G5<br/>DISPATCH_CONCURRENCY workers"]
@@ -454,3 +454,3 @@ stateDiagram-v2
 - **เขียนคิว:** `POST /api/batches` ตรวจครบแล้ว insert `batches` 1 แถว + `items` n แถว (`status='QUEUED'`, `received_at` = เวลาเดียวของชุด) + `item_blobs` ใน **transaction เดียว** · ล้มที่จุดใด rollback ทั้งชุด (ไม่บันทึกรายการใดในชุดนั้น)
-- **ลำดับภายในกลุ่ม** ("เรียงตามเวลาที่รับ") = `items.id` (bigserial เพิ่มตามลำดับ insert · ในชุดเดียวกันเรียงตามลำดับไฟล์ที่ผู้ใช้เลือก) · ใช้ `id` แทน `received_at` เพราะรายการในชุดเดียวกันมีเวลาเท่ากัน
+- **ลำดับภายในกลุ่ม** ("เรียงตามเวลาที่รับ") = `received_at`, `batch_id`, `id` · รายการในชุดเดียวกันมี `received_at` เท่ากัน จึงเรียงต่อด้วย `id` ตามลำดับไฟล์ที่ผู้ใช้เลือก · ใช้ `id` อย่างเดียวไม่ได้ เพราะสองชุดที่บันทึกพร้อมกันอาจได้ `id` สลับกัน
 - **อ่านคิว:** Dispatcher หยิบด้วย `FOR UPDATE SKIP LOCKED` ทีละ 1 รายการ เปลี่ยนเป็น `PROCESSING` แล้ว commit ทันที (ไม่ถือ transaction ค้างระหว่างรอ HTTP)
@@ -476,3 +476,3 @@ stateDiagram-v2
 
-สถานะที่ต้องจำ: `dispatcher_state.urgent_streak` = จำนวนรายการด่วนที่ถูกหยิบ **ติดกัน** ล่าสุด (นับทุกการหยิบด่วน · รีเซ็ตเป็น 0 เมื่อหยิบปกติ หรือ test reset)
+สถานะที่ต้องจำ: `dispatcher_state.urgent_streak` = จำนวนรายการด่วนที่ได้ `seq` ใหม่ **ติดกัน** ล่าสุด (รีเซ็ตเป็น 0 เมื่อรายการปกติได้ `seq` ใหม่ หรือ test reset) · การหยิบรายการที่คืนคิว (มี `seq` แล้ว) ไม่เปลี่ยน `last_seq` และ `urgent_streak`
 
@@ -486,4 +486,4 @@ flowchart TD
     D -->|มี| E{"มีปกติ QUEUED<br/>และ urgent_streak ตั้งแต่ 4?"}
-    E -->|ไม่| U["หยิบด่วน id น้อยสุด<br/>urgent_streak + 1"]
-    E -->|ใช่| N["หยิบปกติ id น้อยสุด<br/>urgent_streak = 0"]
+    E -->|ไม่| U["หยิบด่วนที่รับก่อนสุด<br/>ถ้า seq ว่าง: urgent_streak + 1"]
+    E -->|ใช่| N["หยิบปกติที่รับก่อนสุด<br/>ถ้า seq ว่าง: urgent_streak = 0"]
     F -->|มี| N
@@ -500,6 +500,6 @@ SQL ของการหยิบ (ใน transaction ที่ล็อก `di
 SELECT id, seq FROM items
- WHERE status = 'QUEUED' AND urgent = $urgent
- ORDER BY id
- LIMIT 1
- FOR UPDATE SKIP LOCKED;
+ WHERE status = 'QUEUED'
+   AND id = (SELECT id FROM items WHERE status = 'QUEUED' AND urgent = $urgent
+              ORDER BY received_at, batch_id, id LIMIT 1)
+ FOR UPDATE SKIP LOCKED;                              -- ล็อกเฉพาะแถวแรก ไม่ข้ามไปแถวถัดไป
 -- ถ้าไม่ได้แถว (แถวถูกล็อกชั่วคราว) → COMMIT แล้วลองใหม่รอบถัดไป · ห้ามสลับไปหยิบอีกกลุ่ม เพราะจะผิด 4 : 1
@@ -511,3 +511,4 @@ UPDATE dispatcher_state
    SET last_seq = last_seq + (CASE WHEN $seq_was_null THEN 1 ELSE 0 END),
-       urgent_streak = CASE WHEN $urgent THEN urgent_streak + 1 ELSE 0 END,
+       urgent_streak = CASE WHEN NOT $seq_was_null THEN urgent_streak
+                            WHEN $urgent THEN urgent_streak + 1 ELSE 0 END,
        updated_at = now()
@@ -519,3 +520,3 @@ UPDATE dispatcher_state
 - **สถานการณ์ V9** (หยุด → ปกติ 10 → ด่วน 5 → ด่วน 5 → เปิด): `seq` 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ → ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทั้ง 10 ถูกหยิบก่อนปกติรายการที่ 3 (seq 13) ✔
-- รายการที่ถูกคืนคิว (lease หมด) ใช้ `seq` เดิม ไม่ได้เลขใหม่
+- รายการที่ถูกคืนคิว (lease หมด) ใช้ `seq` เดิม ไม่ได้เลขใหม่ และไม่เปลี่ยนตัวนับ 4 : 1
 
@@ -547,3 +548,3 @@ for k in k0..3:
 | worker ล่ม | reaper (ทุก 10 s ใน Dispatcher และตอน start): `PROCESSING` ที่ `lease_until < now()` → `attempts < 3` คืนเป็น `QUEUED` (seq และ `attempts` เดิม) · `attempts = 3` → `ERROR` |
-| เวลาแย่ที่สุด | 3 × 60 s + 0.9 s backoff < lease ต่อครั้ง 75 s ที่ต่ออายุทุกครั้ง |
+| เวลาแย่ที่สุด | รวมสูงสุดประมาณ 3 × 60 s + 0.9 s backoff = 180.9 s · lease 75 s ต่ออายุทุกครั้งที่ส่ง จึงเทียบกับ timeout 60 s ของครั้งนั้น ไม่ใช่เวลารวม |
 
@@ -776,3 +777,3 @@ server {
 
-API ทดสอบ: `ENABLE_TEST_API != 1` → 404 · header `X-Test-Key` ไม่ตรง `TEST_KEY` → 403 · ไม่ต้องล็อกอิน
+API ทดสอบ: `ENABLE_TEST_API != 1` หรือ `AI_MODE=gpu` → 404 (โหมด gpu ปิดเสมอ แม้ตั้ง `ENABLE_TEST_API=1`) · header `X-Test-Key` ไม่ตรง `TEST_KEY` → 403 · ไม่ต้องล็อกอิน
 
@@ -784,3 +785,3 @@ API ทดสอบ: `ENABLE_TEST_API != 1` → 404 · header `X-Test-Key` ไ
 
-ทุกฟังก์ชันอยู่ใน `hw/app/web/lib/rules.ts` เป็น pure function มี unit test ทุกค่าขอบ · `BUG_MODE=1` เปลี่ยนพฤติกรรมผ่าน `bugOn('<rule>')` ภายในไฟล์นี้ไฟล์เดียว (กติกาที่เลือกเขียนไว้ใน `BUGS-SECRET.md` เท่านั้น)
+ทุกฟังก์ชันอยู่ใน `hw/app/web/lib/rules.js` เป็น pure function มี unit test ทุกค่าขอบ · `BUG_MODE=1` เปลี่ยนพฤติกรรมผ่าน `bugOn('<rule>')` ภายในไฟล์นี้ไฟล์เดียว (กติกาที่เลือกเขียนไว้ใน `BUGS-SECRET.md` เท่านั้น)
 
@@ -946,3 +947,3 @@ docker compose up -d --build
 | V16 | `docker compose stop mock-ai-1` → รอ 10 s → ส่ง 20 รายการ → สถานะสุดท้ายไม่ใช่ `ERROR` ครบ 20 | — | 1 | 6.7 (failover · `proxy_connect_timeout 2s`) · 5.4 (สำรองด้วย G5) |
-| V17 | `BUG_MODE=1` แล้วชุดทดสอบของผู้สอนไม่ผ่านอย่างน้อย 3 กติกา (R1–R4 · G3–G6) | — | 1 | 8 (`bugOn()` ใน `rules.ts` · รายละเอียดใน `BUGS-SECRET.md`) |
+| V17 | `BUG_MODE=1` แล้วชุดทดสอบของผู้สอนไม่ผ่านอย่างน้อย 3 กติกา (R1–R4 · G3–G6) | — | 1 | 8 (`bugOn()` ใน `rules.js` · รายละเอียดใน `BUGS-SECRET.md`) |
 
@@ -959,3 +960,3 @@ docker compose up -d --build
 | อินพุต | ตรวจจำนวน/ชนิด/ขนาดไฟล์ก่อนบันทึก · `filename` แสดงผลผ่าน React (escape อัตโนมัติ) · SQL ใช้ parameter ทุกที่ |
-| API ทดสอบ | ปิดเมื่อ `ENABLE_TEST_API != 1` (โหมด gpu ตั้ง 0) · ต้องมี `X-Test-Key` |
+| API ทดสอบ | ปิดเมื่อ `ENABLE_TEST_API != 1` หรือ `AI_MODE=gpu` · ต้องมี `X-Test-Key` |
 | ชุดวัดผลลับ | ไม่ส่งออกนอกเครื่องเช่า · eval/loadgen ยิงที่ `127.0.0.1:8080` เท่านั้น |
@@ -993,3 +994,3 @@ docker compose up -d --build
 1. **ตรวจชนิดไฟล์ด้วยนามสกุล** (`.jpg` `.jpeg` `.png` ไม่สนตัวพิมพ์) ไม่บังคับ magic bytes เพราะชุดทดสอบอาจใช้ไฟล์สังเคราะห์ · ไฟล์ที่ถอดรหัสไม่ได้ในโหมด GPU จะได้ 422 → ลองครบ 3 → `ERROR` · ไฟล์ 0 ไบต์ปฏิเสธเป็น G2
-2. `urgent_streak` นับการหยิบด่วนติดกันทั้งหมด (ไม่ว่าจะมีปกติรอหรือไม่) · ให้ผลตรงกับค่าขอบ G4 และสถานการณ์ V9
+2. `urgent_streak` นับรายการด่วนที่ได้ `seq` ใหม่ติดกันทั้งหมด (ไม่ว่าจะมีปกติรอหรือไม่ · ไม่นับการหยิบซ้ำหลังคืนคิว) · ให้ผลตรงกับค่าขอบ G4 และสถานการณ์ V9
 3. ความหมาย "ล้มเหลว" ของ `upstream-row` = NGINX เชื่อมต่อ upstream นั้นไม่ได้ หรือได้ 502/504 · HTTP 500 จาก `poison` ถือว่า upstream ยังตอบ (หัวข้อ 6.5)
```

## 5. หลักฐานการทดสอบรอบ 1 ของ Claude

ทดสอบกับ image ที่ build จาก `hw/app/web` + PostgreSQL 16 + AI จำลองที่เขียนขึ้นเฉพาะงานนี้ ในเครือข่ายแยก และลบทั้งหมดแล้ว

| เรื่อง | การทดสอบ | ผล |
|---|---|---|
| Unit test | `node --test lib/rules.js lib/upstream.test.js` | ผ่าน 35/35 |
| BUG_MODE | รัน `rules.js` ด้วย `BUG_MODE=1` | unit test ไม่ผ่าน 4 ข้อตามที่ตั้งใจ (รายละเอียดอยู่ใน `BUGS-SECRET.md` เท่านั้น ตาม DESIGN 1.2) |
| G1 | 0 · 1 · 29 · 30 · 31 รูป | 400 · 201 · 201 · 201 · 400 |
| G2 | 5,242,879 · 5,242,880 · 5,242,881 ไบต์ · มี `.gif` ปน | 201 · 201 · 400 · 400 |
| G3 | ด่วน 0 · 4 · 5 · 6 รูป | 400 · 201 · 201 · 400 |
| G1–G3 | จำนวนแถวหลังทดสอบข้างบน | 71 = ผลรวมของชุดที่รับเท่านั้น |
| G4 | V9: ปกติ 10 แล้วด่วน 5 + 5 | `UUUUNUUUUNUUNNNNNNNN` · seq 1–20 ไม่ซ้ำ |
| G5 | `fail2` · `poison` · JSON เสีย · P=1000 | `WARN` ครั้งที่ 3 · `ERROR` · `ERROR` · `ERROR` · ทุกตัว attempts 3 |
| G5 race | lease หมดขณะผู้ส่งเดิมยังทำงาน | ส่ง 3 ครั้ง ไม่มีครั้งที่ 4 |
| G5 crash | `kill -9` Dispatcher กลางการส่ง แล้วเริ่มใหม่ (เลื่อน lease ให้หมดด้วย SQL) | ได้ `OK` ที่ครั้งที่ 2 · seq เดิม |
| G6 | 180 + 15 + 15 พร้อมกัน · 195 + 5 · 201 · ด่วน 5 | 201 กับ 429 (`Retry-After: 120`) · 201 · 429 (`60`) · 201 |
| G6 race | 14 ชุด ชุดละ 30 รูปพร้อมกันจาก 2 ไซต์ · 5 รอบ | รับ 6 ชุด = 180 รูปทุกรอบ ไม่เคยเกิน 200 |
| G8 | เหตุผล 9 · 10 · 11 ตัวอักษร · staff · admin | 400 · 200 · 200 · 403 · 403 |
| G8 race | แก้ผลพร้อมกัน 6 คำขอ | ประวัติครบ 8 แถว ต่อกันทุกแถว · `original_status` ไม่เปลี่ยน |
| G9–G11 | เวลารับก่อน/ตรง/หลังเที่ยงคืนไทย · CSV | ลงวันถูกทั้ง 4 จุด · CSV ตรงกับรายงาน |
| G12 | items · report · telemetry ของ 4 กลุ่มผู้ใช้ · ส่งงาน | ตรงตารางสิทธิ์ · reviewer/admin ส่งงานได้ 403 · staff2 เห็น 0 รายการของ U1 |
| Reset race | reset ขณะมีคำขอค้าง | ไม่มีผลเก่าย้อนกลับมา · `upstream_stats` ว่าง |

**ไม่ได้ทดสอบในรอบ 1:** NGINX และ failover (ทดสอบเพิ่มในรอบ 3) · หน้าเว็บผ่านเบราว์เซอร์ (อ่านโค้ดอย่างเดียว) · GPU จริง · timeout 60 วินาทีจริง (ทดสอบเพิ่มในรอบ 7)

## 6. ข้อสังเกตที่ไม่นับเป็นข้อผิด

- G2 ตรวจชนิดจากนามสกุลไฟล์เท่านั้น ตรงตาม DESIGN 5.2 ไฟล์ที่ไม่ใช่ภาพแต่ชื่อ `.jpg` จึงผ่านเข้าคิว โดย DESIGN 6.4 กำหนดให้ฝั่ง GPU ตอบ 422
- `BUG_MODE` ไม่มีผลเมื่อ `AI_MODE=gpu` เป็นความตั้งใจ
- (รอบ 15) คอมเมนต์ใน `hw/app/web/lib/rules.js:59` เขียนว่าหยิบ "the oldest id in this group" ซึ่งจะไม่ตรงกับโค้ดหลังใช้ patch ของ CR-09 ที่เรียงตาม `received_at, batch_id, id` ไม่กระทบการทำงาน ควรแก้เป็น "the earliest received item" เมื่อเปิดไฟล์นี้ครั้งต่อไป แต่ไม่อยู่ใน patch
- (รอบ 18) กระดานความรู้กลางมีข้อความของ B05 เวลา 17:59:30 ที่บอกรายละเอียดบั๊กของ `BUG_MODE` หนึ่งข้อ และ `rules.js` ก็อ่านบั๊กได้ครบ B13 ต้องหาบั๊กโดยไม่เปิด `BUGS-SECRET.md` จึงควรให้ B13 ใช้เฉพาะผลจากชุดทดสอบ และระบุใน BUG-HUNT.md ว่าเคยเห็นข้อมูลนี้หรือไม่
- (รอบ 20 · อ่านจากโค้ด ยังไม่ได้ทดสอบ) ถ้าเหตุผลใน `POST /api/items/{id}/override` มีอักขระ `\u0000` PostgreSQL จะไม่รับ และ API จะตอบ 500 แทน 400 transaction ถูก rollback จึงไม่มีการแก้ผลหรือประวัติที่บันทึกครึ่งเดียว พิมพ์ผ่านหน้าเว็บตามปกติไม่เกิด จึงไม่เพิ่มใน patch

## 7. บันทึกรอบตรวจ

| รอบ | ผู้ตรวจ | ผล | หมายเหตุ |
|---|---|---|---|
| 1 | Claude (yolo1) | ขอแก้ CR-01 ถึง CR-04 และ CR-06 | หลักฐานในส่วนที่ 5 |
| 2 | Codex (cyolo1) | **CHANGES** | ยืนยัน CR-01 และ CR-04 พบ CR-08 เพิ่ม |
| 3 | Claude (yolo2) | เสนอ patch ปิด CR-01, CR-02, CR-04, CR-08 | หลักฐานในส่วนที่ 4 · ยังไม่ได้ใช้กับโค้ดจริง |
| 4 | Codex (cyolo1) | **CHANGES** | โค้ดจริงยังไม่เปลี่ยน ยืนยัน CR-08 และพบ CR-09 เพิ่ม |
| 5 | Claude (yolo1) | รวม CR-09 เข้า patch · ยังไม่ APPROVED | หลักฐานในส่วนที่ 4 · โค้ดจริง, CR-03, CR-06 และ DESIGN ยังไม่ถูกแก้ |
| 6 | Codex (cyolo1) | **CHANGES** | ยืนยัน CR-08 บนโค้ดจริงด้วยฐานข้อมูลจำลอง ตรวจแพตช์รอบ 5 ในหน่วยความจำแล้วได้ลำดับถูกต้อง |
| 7 | Claude (yolo2) | ทดสอบ patch เพิ่ม · ยังไม่ APPROVED | V15, V16, AI ล่มกลางคัน และ timeout จริงผ่าน (ส่วนที่ 4) · SHA-256 ของโค้ดจริงยังเป็น `51bff68d2ff6` และ `e72ffbf31605` · CR-03, CR-06 และ DESIGN ยังไม่ถูกแก้ |
| 8 | Codex (cyolo1) | **CHANGES** | ตรวจโค้ดจริงและยืนยัน CR-08 ซ้ำทั้ง 5 จังหวะที่คืน N1 · ผลทดสอบรอบ 7 เป็นของสำเนาที่ใส่แพตช์ |
| 9 | Claude (yolo1) | เพิ่ม patch ของ DESIGN · ยังไม่ APPROVED | โค้ดจริงเหมือนรอบ 8 (SHA-256 เดิมทั้ง `rules.js`, `dispatcher/index.js`, `lib/api.js`) · unit test 35/35 · patch ของ B05 ยังผ่าน `git apply --check` และประกอบในหน่วยความจำได้ `c107e41a4487` กับ `5e6f4b41a7f6` · CR-03 และ CR-06 ยังไม่มีไฟล์ · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ |
| 10 | Codex (cyolo1) | **CHANGES** | ยืนยัน CR-08 ทั้งกรณีคืนงานปกติและงานด่วน ตรวจแพตช์โค้ดและ DESIGN แล้ว ไฟล์จริงยังไม่เปลี่ยน |
| 11 | Claude (yolo1) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | โค้ดจริงเหมือนรอบ 10 · เพิ่มคำสั่งแก้และลำดับงานที่ติดกันในส่วนที่ 1 · ระบุผู้แก้ของ CR-06 |
| 12 | Codex (cyolo1) | **CHANGES** | ยืนยัน CR-08 จากค่าที่ `pick()` เขียนลง `dispatcher_state` ในแบบจำลอง · ยังไม่พบการแก้ไฟล์จริง |
| 13 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | โค้ดจริงเหมือนรอบ 12 · ทดสอบโค้ดเดิมคู่กับ patch บน PostgreSQL 16 · เพิ่มเงื่อนไข CR-02 ใน patch ของ DESIGN |
| 14 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` เท่ากับรอบ 13 · ยังไม่มีไฟล์ของ CR-03 และ CR-06 · รันคำสั่งแก้ในส่วนที่ 1 บนสำเนาแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ และ `.env.example` 17 บรรทัด · unit test 35/35 ทั้งโค้ดจริงและสำเนา · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 15 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | SHA-256 ของไฟล์จริงทั้ง 4 ไฟล์เท่ากับรอบ 14 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่าน · ใช้ patch กับสำเนาชั่วคราวในคอนเทนเนอร์ (mount โค้ดจริงแบบอ่านอย่างเดียว) แล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งโค้ดจริงและสำเนา · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 16 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` เท่ากับรอบ 15 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · ใช้ patch บนสำเนาชั่วคราวแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test บนสำเนาผ่าน 35/35 · ไม่ได้รัน unit test บนไฟล์จริง, PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 17 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | อ่าน `rules.js`, `dispatcher/index.js`, route ของ batches, override, report/csv และ test กับ schema ซ้ำเทียบตาราง G1–G12 และ R1–R4 ของโจทย์ · SHA-256 ของไฟล์จริงทั้ง 4 ไฟล์เท่ากับรอบ 16 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่าน · ใช้ patch กับสำเนาในคอนเทนเนอร์แล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 18 | Claude (yolo1) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | อ่าน `rules.js`, `dispatcher/index.js`, `lib/api.js`, `lib/data.js`, route ของ batches, override และ test กับ schema ซ้ำ · SHA-256 ของไฟล์จริงทั้ง 4 ไฟล์เท่ากับรอบ 17 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริง · ใส่ patch บนสำเนาในคอนเทนเนอร์ด้วยสคริปต์ Node ที่เทียบบริบททุกบรรทัด (คอนเทนเนอร์ติดตั้ง git ไม่ได้) แล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ (Node 22.24.0) · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 19 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | อ่าน `rules.js`, `dispatcher/index.js` และ route ของ batches ซ้ำ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` เท่ากับรอบ 18 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริง · ใส่ patch บนสำเนาในคอนเทนเนอร์ด้วยสคริปต์ Node ที่เทียบบริบททุกบรรทัด แล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ (Node 22.24.0) · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 20 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ที่ต้องแก้ | อ่าน `rules.js`, `dispatcher/index.js`, ไฟล์อื่นใน `lib/`, route ทั้งหมดใน `app/api/` และ schema ซ้ำเทียบ G1–G12 และ R1–R4 ของโจทย์ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` เท่ากับรอบ 19 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริง · unit test ของไฟล์จริง 35/35 (Node 22.24.0) · รอบนี้ไม่ได้ใส่ patch บนสำเนา ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจ (`state.json` ระบุว่า cyolo1 โควตาหมด) |
| 21 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | ตรวจสถานะตามข้อแก้ไข 5 ข้อของผู้ตรวจเวลา 20:39 น. ยังไม่มีข้อใดถูกทำ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` เท่ากับรอบ 20 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริงทั้ง 3 ไฟล์ · unit test ของไฟล์จริง 35/35 (Node 22.24.0) · รอบนี้ไม่ได้อ่านโค้ดทั้งชุดซ้ำ ไม่ได้ใส่ patch บนสำเนา ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจ |
| 22 | Claude (yolo1) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | อ่าน `rules.js` (ส่วนกติกา), `dispatcher/index.js`, `lib/api.js`, `lib/data.js` และ route ของ batches กับ override เทียบตาราง G1–G12 และ R1–R4 ของโจทย์ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` เท่ากับรอบ 21 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริง · ใช้ patch กับสำเนาชั่วคราวแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ (Node 22.24.0) · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 23 | Claude (yolo1) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | ตรวจข้อแก้ไข 5 ข้อของผู้ตรวจเวลา 20:53 น. ยังไม่มีข้อใดถูกทำ · อ่าน `rules.js` (ส่วนกติกา), `dispatcher/index.js`, `lib/api.js`, `lib/data.js`, route ทั้งหมดใน `app/api/` และ schema ซ้ำ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` เท่ากับรอบ 22 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริงทั้ง 3 ไฟล์ · unit test ของโค้ดปัจจุบัน 35/35 · รอบนี้ใส่ patch บนสำเนาไม่สำเร็จเพราะคอนเทนเนอร์ไม่มีคำสั่ง `patch` จึงไม่มีผลทดสอบใหม่ของโค้ดที่แก้ · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 24 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | ทำงานพร้อมกับรอบ 23 (20:53 น.) · SHA-256 ของไฟล์จริงทั้ง 4 ไฟล์เท่ากับรอบ 23 และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · อ่าน `dispatcher/index.js` ซ้ำ ข้อพบเดิมยังอยู่ · ใช้ patch กับสำเนาชั่วคราวสำเร็จและได้ SHA-256 ตรงทั้ง 3 ไฟล์ ซึ่งรอบ 23 ทำไม่ได้ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ (Node 22.24.0) · ไม่ได้อ่านโค้ดส่วนอื่นซ้ำทั้งชุด ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจ (`state.json` ระบุว่า cyolo1 โควตาหมด) |
| 25 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ | ตรวจข้อแก้ไข 5 ข้อของผู้ตรวจเวลา 20:54 น. ยังไม่มีข้อใดถูกทำ · SHA-256 ของ `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` ยังเป็นค่าก่อนแก้ และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · ใช้ patch กับสำเนาชั่วคราวแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ · รอบนี้ไม่ได้อ่านโค้ดซ้ำ ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจ |
| 26 | Claude (yolo1) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | อ่าน `rules.js`, `dispatcher/index.js`, `lib/api.js`, `lib/data.js`, route ของ batches, override และ test กับ schema ซ้ำ ข้อพบเดิมยังอยู่ · SHA-256 ของ `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` ยังเป็นค่าก่อนแก้ และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · ใช้ patch กับสำเนาชั่วคราวแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ · เวลา 20:55 น. พบ `team.py run --resume` 2 process (PID 2927 และ 3611) รัน run เดียวกัน จึงมี worker ของ B09 สองตัวเขียนไฟล์นี้พร้อมกัน · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 27 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | อ่าน `rules.js`, `dispatcher/index.js`, `lib/api.js`, `lib/db.js`, `lib/data.js`, `lib/upstream.js`, route ของ batches, override และ test กับ schema ซ้ำเทียบ R1–R4 และ G4–G12 ของโจทย์ ข้อพบเดิมยังอยู่ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` ยังเป็นค่าก่อนแก้ และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · ใช้ patch กับสำเนาชั่วคราวแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 28 | Claude (yolo2) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | ตรวจตามข้อแก้ไข 5 ข้อของผู้ตรวจ (yolo1 · 20:57 น.) ยังไม่มีข้อใดถูกทำ · อ่าน `rules.js` และ `dispatcher/index.js` ซ้ำ ข้อพบเดิมยังอยู่ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` ยังเป็นค่าก่อนแก้ และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริง · ใช้ patch กับสำเนาชั่วคราวแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ (Node 22.24.0) · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 29 | Claude (yolo1) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | อ่าน `rules.js`, `dispatcher/index.js` และ `lib/api.js` ซ้ำเทียบโจทย์ข้อ 7 ข้อพบเดิมยังอยู่ · SHA-256 ของ `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` ยังเป็นค่าก่อนแก้ และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · ใช้ patch กับสำเนาชั่วคราวแล้วได้ SHA-256 ตรงทั้ง 3 ไฟล์ · unit test 35/35 ทั้งไฟล์จริงและสำเนาที่แก้ · ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 30 | Claude (yolo1) | ยังไม่ APPROVED · ไม่มีข้อพบใหม่ในโค้ด | อ่าน `rules.js` (ส่วนกติกา), `dispatcher/index.js` และ `requireTestKey()` เทียบโจทย์ ข้อพบเดิมยังอยู่ · SHA-256 ของ `rules.js`, `dispatcher/index.js`, `lib/api.js` และ `DESIGN.md` ยังเป็นค่าก่อนแก้ และยังไม่มีไฟล์ของ CR-03 กับ CR-06 · `git apply --check` ผ่านกับไฟล์จริงทั้ง 3 ไฟล์ · unit test ของไฟล์จริง 35/35 · เรียก Codex จริงแล้วใช้ไม่ได้ (cyolo1 โควตาหมด) · ไม่ได้ใส่ patch บนสำเนา ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU และ Codex ยังไม่ได้ตรวจรอบนี้ |
| 31 | Claude (yolo1 · B14) | ใช้ patch กับไฟล์จริง · รอ Codex ตรวจ | ดูส่วนที่ 0 |

### ผลตามข้อแก้ไขของผู้ตรวจ (สถานะ ณ รอบ 30)

ผลตรวจเวลา 21:15 น. มี 5 ข้อเรื่องเดียวกับตารางนี้

| ข้อแก้ไข | สถานะ | สิ่งที่ยังขาด |
|---|---|---|
| 1. ใช้ patch กับโค้ดจริง (CR-01, 02, 04, 08, 09) | **ยังไม่ทำ** | `dispatcher/index.js` และ `lib/api.js` เป็นไฟล์ของ B05 ซึ่ง B09 ถูกห้ามแก้ |
| 2. ใช้ patch กับ `DESIGN.md` (CR-07 และลำดับคิวกับตัวนับในหัวข้อ 5.1, 5.3) | **ยังไม่ทำ** | เป็นไฟล์ของ B02 |
| 3. สร้าง `hw/app/.env.example` (CR-03) และ `hw/docs/BUGS-SECRET.md` (CR-06) | **ยังไม่ทำ** | ไฟล์แรกยังไม่มีผู้รับผิดชอบ เนื้อหาพร้อมใช้อยู่ใน CR-03 · ไฟล์ที่สองเป็นงานของ B03 |
| 4. build ใหม่และทดสอบไฟล์จริง (CR-01, 02, 04, 08, 09 และ V9) | **ยังทำไม่ได้** | ต้องทำข้อ 1–3 ก่อน |
| 5. ให้ Codex ตรวจโค้ดจริงจนอนุมัติ | **ยังทำไม่ได้** | ต้องทำข้อ 1–4 ก่อน และต้องตั้งผู้ตรวจเป็น `cyolo` หรือให้ผู้ใช้ปรับเกณฑ์ |

### หลักฐานรอบ 13 ของ Claude (yolo2)

รัน `dispatcher/index.js` เป็น process จริงกับ PostgreSQL 16 และ migration จริง โดยใช้ AI จำลองที่เขียนขึ้นเฉพาะรอบนี้ แต่ละกรณีใช้ฐานข้อมูลแยก ทำในคอนเทนเนอร์ที่ mount โค้ดจริงแบบอ่านอย่างเดียว

| เรื่อง | การทดสอบ | โค้ดจริงตอนนี้ | สำเนาที่ใช้ patch |
|---|---|---|---|
| CR-08 ปกติคืนคิว | ตั้ง N1 เป็นรายการคืนคิว (seq 1) มี U1–U5 และ N2 รอ | `N1 U1 U2 U3 U4 U5 N2` | `N1 U1 U2 U3 U4 N2 U5` |
| CR-08 ด่วนคืนคิว | ตั้ง U1 เป็นรายการคืนคิว (seq 1) มี U2–U6, N1 และ N2 รอ | `U1 U2 U3 N1 U4 U5 U6 N2` | `U1 U2 U3 U4 N1 U5 U6 N2` |
| CR-01 | ล็อก `k0` ไว้ 2.5 วินาทีแล้วปล่อย | หยิบ 2 รายการระหว่างล็อก · `k1 k2 k0` | ไม่หยิบระหว่างล็อก · `k0 k1 k2` |
| CR-09 | id เรียง A1 B1 A2 โดย A1 กับ A2 รับก่อน B1 | `A1 B1 A2` | `A1 A2 B1` |
| CR-04 | `\u0000` ใน `raw` · `\ud800` ใน `raw` · body เสียที่มีไบต์ NUL (รอ 8 วินาที) | ค้าง `PROCESSING` ทั้ง 3 รายการ | `OK` ครั้งที่ 1 · `OK` ครั้งที่ 1 · `ERROR` ครั้งที่ 3 |
| CR-02 | เรียก `requireTestKey()` ตรง ด้วย key ที่ถูกต้องและ `ENABLE_TEST_API=1` | mock ผ่าน · gpu **ผ่าน** | mock ผ่าน · gpu 404 |
| V9 | ปกติ 10 แล้วด่วน 5 + 5 | `UUUUNUUUUNUUNNNNNNNN` | เหมือนกัน |
| G5 | `fail2` · `poison` · ปกติ | `OK` ครั้งที่ 3 · `ERROR` ครั้งที่ 3 · `OK` ครั้งที่ 1 | เหมือนกัน |
| สุ่ม `kill -9` | 48 รายการ · kill 5 ครั้ง · 2 รอบ | ลำดับในกลุ่มผิด 4 จุดทั้งสองรอบ | ลำดับในกลุ่มถูกทั้งสองรอบ |
| Unit test | `node --test lib/rules.js lib/upstream.test.js` (Node 22.24.0) | 35/35 | 35/35 |

- รอบสุ่ม `kill -9` ทั้งสองฉบับไม่มีรายการค้าง seq 1–48 ครบ ส่งสูงสุด 2 ครั้งต่อรายการ และไม่ใช้เลขครั้งซ้ำ รอบนี้ด่วนติดกันไม่เกิน 4 ทั้งสองฉบับ จึงแยกผลของ CR-08 ไม่ได้ ให้ใช้สองแถวแรกของตารางแทน
- กรณีคืนคิวและลำดับรับของ CR-08 กับ CR-09 ตั้งค่าด้วย SQL โดยตรง ไม่ได้ส่งผ่าน API ส่วน lease ในรอบ `kill -9` เลื่อนให้หมดด้วย SQL
- SHA-256 ของไฟล์จริงขึ้นต้น `efb1d623e55d` (`rules.js`), `51bff68d2ff6` (`dispatcher/index.js`), `e72ffbf31605` (`lib/api.js`) และ `37730c2845bc` (`DESIGN.md`) เท่ากับรอบ 12 ทุกไฟล์ และยังไม่มี `hw/app/.env.example` กับ `hw/docs/BUGS-SECRET.md`
- รอบนี้ไม่ได้รันหน้าเว็บ, API ผ่าน HTTP, NGINX หรือ GPU

### หลักฐานรอบ 12 ของ Codex (cyolo1)

- เทียบ FR-06–09, BR-G4–G7, BR-R1–R4 และ NFR-08 กับ DESIGN §5 และ §8 บน Node 22.24.0 รัน `node --test lib/rules.js lib/upstream.test.js` ใน `hw/app/web` ผ่าน 35/35 ตรวจแยกตามช่วงค่ารอบ 2 ตรง R1–R4 และ G7 ครบ 3,888 ชุด และ G6 ครบ 6,030 คู่
- **CR-08** เรียก `pick()` จากไฟล์จริงคู่กับ `chooseUrgent()` จำลองเฉพาะฐานข้อมูลในหน่วยความจำตามกรณี N1 รอบ 10 คืน N1 หลังหยิบด่วน 0–4 รายการ แยก 5 รอบ ได้ค่า `(last_seq, urgent_streak)` หลัง U4 → หยิบ N1 ซ้ำ → U5 เป็น `(5,4) → (5,0) → (6,1)` ทุกรอบ N2 จึงได้เลข 7 ทั้งที่รอตลอด ต้องคง `(5,4)` เมื่อหยิบ N1 ซ้ำ แล้วให้ N2 ได้เลข 6 และ U5 ได้เลข 7 ตรวจซ้ำหลังแก้ด้วยกรณีนี้และ V9
- `git apply --check --verbose` ผ่านครบ 3 ไฟล์ แต่ SHA-256 ของ dispatcher, API และ DESIGN ยังขึ้นต้น `51bff68d2ff6`, `e72ffbf31605` และ `37730c2845bc` ตรงกับฉบับก่อนแก้ ยังไม่พบไฟล์ CR-03 และ CR-06 เมื่อใช้แพตช์ CR-02 ให้ระบุใน DESIGN บรรทัดเดิม 777 และ 960 ด้วยว่าโหมด GPU ตอบ 404 แม้ตั้ง `ENABLE_TEST_API=1` เพราะแพตช์เอกสารปัจจุบันยังไม่ครอบคลุมเงื่อนไขนี้
- รอบนี้แก้เฉพาะรายงานตามขอบเขต B09 ไม่ได้รัน PostgreSQL เว็บ NGINX หรือ GPU ซ้ำ ผลทดสอบบนสำเนาในส่วนที่ 4 จึงยังใช้ยืนยันการแก้ไฟล์จริงไม่ได้

### หลักฐานรอบ 11 ของ Claude (yolo1)

- SHA-256 ของไฟล์จริงขึ้นต้น `efb1d623e55d` (`rules.js`), `51bff68d2ff6` (`dispatcher/index.js`), `e72ffbf31605` (`lib/api.js`) และ `37730c2845bc` (`DESIGN.md`) เท่ากับรอบ 10 ข้อพบทุกข้อในส่วนที่ 2 จึงมีสถานะเดิม
- `node --test lib/rules.js lib/upstream.test.js` ด้วย Node 22.24.0 ผ่าน 35/35 บนไฟล์จริง
- ดึง patch ด้วยคำสั่ง `awk` ในส่วนที่ 1 แล้ว `git apply --check` ผ่านทั้งสามไฟล์ ประกอบในหน่วยความจำได้ `c107e41a4487`, `5e6f4b41a7f6` และ `a390ece52d17` ไม่ได้เขียนลงไฟล์จริง
- ดึงเนื้อหา CR-03 ด้วยคำสั่ง `awk` แล้วรัน `docker compose config` ได้ผลเท่ากับค่าเริ่มต้นของ compose ทุกบรรทัด
- ยังไม่พบไฟล์ `hw/app/.env.example` และ `hw/docs/BUGS-SECRET.md`
- รอบนี้ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU

### หลักฐานรอบ 10 ของ Codex (cyolo1)

- ตรวจ FR-06–09, BR-G1–G12, BR-R1–R4 และ NFR-08 เทียบกับ DESIGN §5 และ §8 แล้วรัน `node --test lib/rules.js lib/upstream.test.js` จาก `hw/app/web` ด้วย Node 22.24.0 ผ่าน 35/35 ข้อ ตรวจแยกตามช่วงค่ารอบ 2 แล้วตรง R1–R4 กับ G7 ทั้ง 3,888 ชุด และ G6 ทั้ง 6,030 คู่
- **CR-08** เรียก `pick()` กับ `chooseUrgent()` โดยจำลองผล SQL ในหน่วยความจำ ให้ชื่อ N แทนปกติและ U แทนด่วน ให้แถวแรกได้ seq 1 แล้วเพิ่มรายการที่เหลือตามลำดับในกลุ่ม จำลองให้แถวแรกคืนคิวพร้อม seq เดิมหลังหยิบรายการอื่นอีก 0–4 ครั้ง แยกครั้งละหนึ่งจังหวะ เปรียบเทียบตามเลขที่แจกครั้งแรก

| รายการคืนคิว | จังหวะที่คืน | ลำดับจากไฟล์จริง | ลำดับจากแพตช์ในหน่วยความจำ |
|---|---|---|---|
| N1 | 0–4 | N1 U1 U2 U3 U4 U5 N2 | N1 U1 U2 U3 U4 N2 U5 |
| U1 | 0–2 | U1 U2 U3 N1 U4 U5 U6 N2 | U1 U2 U3 U4 N1 U5 U6 N2 |
| U1 | 3–4 | U1 U2 U3 U4 N1 U5 U6 N2 | U1 U2 U3 U4 N1 U5 U6 N2 |

การหยิบ N1 ซ้ำรีเซ็ตตัวนับก่อนถึงคิว N2 ส่วนการหยิบ U1 ซ้ำเพิ่มตัวนับโดยไม่ได้แจกเลขใหม่ จึงให้ B05 ทดสอบทั้งสองกรณีหลังแก้ `dispatcher/index.js:28–32` โดยยืนยันว่าหยิบซ้ำแล้วทั้ง `urgent_streak` และ `last_seq` คงเดิม

- ตรวจทั้งสองกรอบ diff ด้วย `git apply --check` ผ่าน เมื่อนำมาประกอบในหน่วยความจำได้ SHA-256 ตรงส่วนที่ 4 ทั้งสามไฟล์ แต่ไฟล์จริงของ dispatcher, API และ DESIGN ยังขึ้นต้น `51bff68d2ff6`, `e72ffbf31605` และ `37730c2845bc` ตามลำดับ จึงยังเปิด CR-01/02/04/07/08/09 และยังไม่พบไฟล์ CR-03/06 จากการตรวจชื่อไฟล์
- รอบนี้แก้เฉพาะรายงานตามขอบเขต B09 ไม่ได้รันเว็บ PostgreSQL NGINX หรือ GPU ซ้ำ แบบจำลองใช้ลำดับรับตรงกับ id และไม่มีการล็อกแถว จึงใช้ยืนยันเฉพาะผลของการคืนคิว ไม่ใช้ยืนยัน CR-01 หรือ CR-09

### หลักฐานรอบ 8 ของ Codex (cyolo1)

- เทียบ FR-06–09 และ BR-G4–G7 กับ DESIGN §5 และ §8 แล้วตรวจ SHA-256 ของ `rules.js`, `dispatcher/index.js` และ `lib/api.js` ตามลำดับ ได้ `efb1d623e55d`, `51bff68d2ff6` และ `e72ffbf31605` ที่ต้นค่า คำสั่ง `git apply --check` ผ่านทั้งสองไฟล์ในแพตช์ ส่วนโค้ดจริงยังมี CR-01/02/04/08/09 ขอบเขต B09 อนุญาตให้แก้เฉพาะรายงานนี้
- จาก `hw/app/web` รัน `node --test lib/rules.js lib/upstream.test.js` ด้วย Node 22.24.0 ผ่าน 35/35 ข้อ ตรวจแยกตามช่วงรอบ 2 ได้ผลตรง R1–R4 และ G7 ครบ 3,888 ชุด และ G6 ครบ 6,030 คู่ สำหรับ G9–G10 ไล่ตัวหาร D ตั้งแต่ 0 ถึง 500 และ OK ตั้งแต่ 0 ถึง D โดยมี WARN = D − OK, INVALID = 2, ERROR = 1 ตรวจการปัดครึ่งขึ้นด้วยเศษจากการหาร ผลอัตรา สี และยอดรวมตรงครบ 125,751 คู่
- **CR-08** เรียก `pick()` จากโค้ดจริงร่วมกับ `chooseUrgent()` โดยจำลองผล SQL ในหน่วยความจำ ให้ N1 ได้ seq 1 แล้วเพิ่ม N2 และ U1–U5 คืน N1 พร้อม seq เดิมหลังหยิบด่วนไป 0, 1, 2, 3 หรือ 4 รายการ แยกเป็น 5 รอบ เมื่อครบ U4 ระบบหยิบ N1 ซ้ำและรีเซ็ต `urgent_streak` ที่บรรทัด 32 ทุกครั้ง จึงได้ `N1 U1 U2 U3 U4 U5 N2` ตามเลขครั้งแรก ต้องได้ `N1 U1 U2 U3 U4 N2 U5` ให้เพิ่มกรณีนี้เป็น regression test ในบล็อกเจ้าของ dispatcher
- DESIGN §5.1, §5.3 และ §12 ข้อ 2 ยังต้องปรับเรื่องลำดับและการนับครั้งแรก ส่วน §5.4 ควรแก้ข้อความ `3 × 60 s + 0.9 s < 75 s` ให้ชัดว่า 180.9 วินาทีคือเวลารวม และโค้ดต่ออายุ lease 75 วินาทีแยกแต่ละครั้ง ยังไม่พบไฟล์ CR-03 และ CR-06 ตรวจเฉพาะการมีอยู่ของไฟล์ รอบนี้ไม่ได้รัน PostgreSQL, เว็บ, NGINX หรือ GPU ซ้ำ

### หลักฐานรอบ 2 ของ Codex

ตรวจ `lib/rules.js` (SHA-256 ขึ้นต้น `efb1d623e55d`) และ `dispatcher/index.js` (`51bff68d2ff6`) เทียบ REQUIREMENTS §1–4 และ DESIGN §5, §8, §10 รวมถึงการล็อกใน API รับชุด แก้ผล และ reset

| วิธีตรวจ | ผลที่ได้ |
|---|---|
| Node 22.24.0 จาก `hw/app/web` รัน `node --test lib/rules.js lib/upstream.test.js` | ผ่าน 35/35 รวมแบบจำลอง V9 ใน unit test |
| เทียบ `statusOf(answer,false)` กับลำดับ INVALID → ALERT → WARN → OK ใช้ `2*NV > P` สำหรับเกินครึ่ง กวาด P และ NV 0–17, NH 0–2, NM 0–3 | ตรงกัน 3,888/3,888 ชุด |
| เทียบ `checkQueue` กับสูตร G6 สำหรับ P 0–200 และ n 1–30 | ตรงกัน 6,030/6,030 คู่ ตรวจพบว่า API ล็อก 6006 ก่อนนับและ insert ใน transaction เดียว |
| CR-01 ใช้ PostgreSQL 16 แยกชั่วคราว โหลด migration จริง เปิดสอง connection ล็อก k0 แล้วรัน SQL | คำสั่งเดิมเลือก k1 คำสั่งที่เสนอได้ 0 แถวระหว่างล็อก และได้ k0 หลังปลดล็อก |
| CR-04 แปลง JSON ที่มี `\u0000` เป็น JSONB บน PostgreSQL 16 และอ่านเส้นทางข้อผิดพลาดใน `handle()` กับ `worker()` | DB ปฏิเสธจริง บรรทัด 112 ส่งข้อผิดพลาดไปที่ catch ซึ่งเพียงบันทึก log และพัก ไม่มีการจบ attempt ในรอบนั้น |
| CR-08 จำลองด้วย `chooseUrgent()` จริงและสมการอัปเดต seq กับ streak จาก `pick()` | ได้ seq ของ U5 = 6 และ N2 = 7 ตามส่วนที่ 3 ยังไม่ได้รันกรณีนี้กับ worker จริง |
| ตรวจไฟล์และการตั้งค่า | ไม่พบไฟล์ CR-03 และ CR-06 ส่วน CR-02 ยังเปิดตามค่าเริ่มต้น Compose และ `requireTestKey()` ไม่ตรวจโหมด GPU |

รอบนี้ไม่ได้รัน V9 ผ่านเว็บหรือทดสอบ GPU จริง ผลการทดสอบระบบในส่วนที่ 5 เป็นของรอบแรกเท่านั้น

### หลักฐานรอบ 4 ของ Codex (cyolo1)

- ตรวจ BR-G1–G12 และ BR-R1–R4 กับโค้ด รวมถึง DESIGN §5 และ §8 รัน `node --test lib/rules.js lib/upstream.test.js` ด้วย Node 22.24.0 ผ่าน 35/35 บนไฟล์จริง
- SHA-256 ของ dispatcher และ API ยังขึ้นต้น `51bff68d2ff6` และ `e72ffbf31605` ตามลำดับ ตรวจแพตช์ส่วนที่ 4 ด้วย `git apply --check` ผ่าน เมื่อนำ diff มาประกอบในหน่วยความจำได้ `6ce588d6ef7d` และ `5e6f4b41a7f6` ตรงตามรอบ 3 ค่านี้ใช้ยืนยันเฉพาะแพตช์เดิม เมื่อแก้ CR-09 แล้วค่า dispatcher จะเปลี่ยนอีก
- CR-08 เรียก `pick()` และ `chooseUrgent()` โดยจำลองฐานข้อมูล คืน N1 ที่มี seq 1 หลังหยิบ U4 ระหว่างที่ N2 รออยู่ ฉบับจริงได้ `N1 U1 U2 U3 U4 U5 N2` ฉบับแพตช์ได้ `N1 U1 U2 U3 U4 N2 U5` จึงยืนยันว่าชุดทดสอบที่ผ่านยังไม่ครอบคลุมการคืนคิวนี้
- CR-09 เรียก handler จาก `app/api/batches/route.js` ด้วย FormData สองชุดและจำลองจังหวะ transaction ตามส่วนที่ 3 ได้คู่ (id, เวลารับจำลอง) ของ A1, B1, A2 เท่ากับ (1, t1), (2, t2), (3, t1) โดย t1 < t2 ทั้ง SQL เดิมและแพตช์เรียง id จึงให้ B1 มาก่อน A2
- ตรวจซ้ำแล้ว `requireTestKey()` ไม่ตรวจโหมด GPU และ `handle()` ยังเรียก `record()` โดยตรง ยังขาดไฟล์ CR-03 กับ CR-06 และ DESIGN §5.3 ยังนับทุกการหยิบ รอบนี้ไม่ได้รัน PostgreSQL, เว็บ หรือ GPU จริง ผลการทดสอบระบบของรอบ 3 อยู่ในส่วนที่ 4

### หลักฐานรอบ 6 ของ Codex (cyolo1)

- เทียบ REQUIREMENTS §2–4 กับ DESIGN §5, §6, §8 และ §10 ตรวจ SHA-256 ของ `rules.js`, `dispatcher/index.js` และ `lib/api.js` ได้ค่านำหน้า `efb1d623e55d`, `51bff68d2ff6` และ `e72ffbf31605` ตามลำดับ สองไฟล์หลังยังตรงกับต้นฉบับก่อนใช้แพตช์
- Node 22.24.0 รัน `node --test lib/rules.js lib/upstream.test.js` ใน `hw/app/web` ผ่าน 35/35 ข้อ ตรวจแยกตามช่วงค่าในรอบ 2 ได้ผลตรง R1–R4 และ G7 ครบ 3,888 ชุด และตรง G6 ครบ 6,030 คู่
- จำลองฐานข้อมูลให้ `pick()` หยิบ N1 ก่อน แล้วเพิ่ม N2 และ U1–U5 ลงคิว เมื่อหยิบ U4 เสร็จให้คืน N1 พร้อมเลขเดิม โค้ดบรรทัด 32 รีเซ็ต `urgent_streak` เมื่อหยิบ N1 ซ้ำ จึงได้ `N1 U1 U2 U3 U4 U5 N2` ตาม `data-seq` แพตช์รอบ 5 ให้ `N1 U1 U2 U3 U4 N2 U5` ตาม BR-G4
- `git apply --check` ผ่านทั้งสองไฟล์ ประกอบแพตช์ในหน่วยความจำได้ค่านำหน้า `c107e41a4487` และ `5e6f4b41a7f6` ตรงกับส่วนที่ 4 ตรวจโค้ดจริงแล้วยังพบ SQL ที่ข้ามแถวล็อกและเรียงตาม id ส่วน `handle()` ยังเรียก `record()` โดยตรง และ `requireTestKey()` ยังไม่ตรวจโหมด GPU
- ยังขาดไฟล์ CR-03 และ CR-06 ตรวจเฉพาะการมีอยู่ของไฟล์ เอกสาร DESIGN §5.1 และ §5.3 ยังอ้างลำดับตาม id และนับทุกการหยิบ รอบนี้ไม่ได้รัน PostgreSQL, เว็บ, failover หรือ GPU จริง เมื่อ B05 แก้แล้วให้ทดสอบกรณีในส่วนที่ 4 กับไฟล์จริง รวมถึง V15–V16 ที่ยังไม่มีผลของแพตช์รอบ 5
