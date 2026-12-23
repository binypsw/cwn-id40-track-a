# FIX-B05 · SiteGate (งาน F1 · run trackA-fix-20261223 · Claude yolo1 · 23 ธ.ค. 2569)

**ผล: ผ่าน** · CR-01, CR-02, CR-04, CR-08, CR-09

## สิ่งที่เบี่ยงจากคำสั่ง

- **F1 ไม่ได้แก้โค้ด** เพราะ patch ส่วนที่ 4 ถูกใช้กับไฟล์จริงแล้วโดย B14 (CODE-REVIEW ส่วนที่ 0) ถ้า apply ซ้ำจะไม่ผ่านหรือซ้ำซ้อน
- ไม่มี `hw/test/rules.test.mjs` จึงรัน unit test ที่มีจริง คือ `lib/rules.js` กับ `lib/upstream.test.js`
- เทสต์ dispatcher (`regression/cr-regression.mjs`) รีเซ็ตคิวและเขียนทับ `evidence/b14` จึงรันบนสำเนาใน `/tmp` แทน

## ไฟล์ก่อน-หลัง

| ไฟล์ | ก่อน (sha256) | หลัง = ไฟล์ปัจจุบัน (sha256) |
|---|---|---|
| `hw/app/web/dispatcher/index.js` | `51bff68d2ff61fb0d41b3238e2e200d59acdfd71c4172707340d2122b9c3cf50` | `c107e41a4487d091e1d6709adcb3f3b8c4efe3491c75a71f32cbb0aec5d3da04` |
| `hw/app/web/lib/api.js` | `e72ffbf316058f359e4e3b7bccfb4e0738df448e55299a390a61d3645f483bc7` | `5e6f4b41a7f6d5fd8b4d540e8cfb1053cf1b864849f81c6b9d7ad10b2f028bde` |

ค่า "ก่อน" ได้จากการย้อน patch (`git apply -R`) บนสำเนา ไม่ใช่ snapshot ที่ F1 เก็บเอง ค่าตรงกับที่ CODE-REVIEW บันทึกไว้ และ apply กลับได้ค่า "หลัง" ตรงกัน

ความต่างก่อน → หลัง:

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

## ผลรัน test จริง

Unit test (Node v22.24.0, ใน `hw/app/web`): `node --test lib/rules.js lib/upstream.test.js` → tests 35 · pass 35 · fail 0

`node --check dispatcher/index.js` และ `lib/api.js` ผ่าน

`node --test ../../test/rules.test.mjs` → `Could not find` (ไม่มีไฟล์)

Regression บน compose project แยก `f1-verify` (พอร์ต 13430 และ 18080, ตัด mount `.git`, build ใหม่จากสำเนาของโค้ดปัจจุบัน; sha256 ในคอนเทนเนอร์ตรงกับคอลัมน์ "หลัง"; ลบชุดทดสอบแล้วหลังรัน):

```
PASS CR-08a คืนคิว N1 (seq 1) ลำดับ data-seq: ["N1","U1","U2","U3","U4","N2","U5"]
PASS CR-08b คืนคิว U1 (seq 1) ลำดับ data-seq: ["U1","U2","U3","U4","N1","U5","U6","N2"]
PASS CR-01 ล็อก k0 ยังถืออยู่ · จำนวนที่ถูกหยิบระหว่างล็อก: [1,0]
PASS CR-01 ลำดับหลังปล่อยล็อก: ["k0","k1","k2"]
PASS CR-09 ลำดับ id สลับจริง (เงื่อนไขตั้งต้น): ["A1","B1","A2"]
PASS CR-09 ลำดับ data-seq: ["A1","A2","B1"]
PASS CR-04 สถานะ/ครั้งที่ส่ง/แถว attempts หลัง 6 วินาที: ["nul OK/1/1","sur OK/1/1","bad ERROR/3/3"]
PASS CR-02 gpu: pause และ reset: [404,404]
PASS CR-02 ข้อมูลยังอยู่ครบ: 3
PASS คืนระบบ AI_MODE BUG_MODE AI_BASE_URL: ["mock","0","http://nginx:8080"]
10/10
```

## ข้อที่ยังไม่ผ่าน / ยังไม่ได้ตรวจ

- ไม่มีข้อที่ทดสอบแล้วไม่ผ่าน
- ไม่ได้ตรวจรอบนี้: หน้าเว็บผ่านเบราว์เซอร์ · GPU จริง · ฐานข้อมูลหลุดระหว่าง commit
- CODE-REVIEW ส่วนที่ 0 ระบุว่ายังไม่ APPROVED เพราะ Codex ยังไม่ได้ตรวจโค้ดหลังแก้
