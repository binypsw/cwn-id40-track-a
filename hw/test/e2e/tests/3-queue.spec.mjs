import { compose, logLines, sleep, sql } from '../lib/env.mjs';
import { OK, POISON, WARN, many, pad, tc } from '../lib/fixture.mjs';

const n10 = Array.from({ length: 10 }, (_, i) => `N${pad(i + 1)}`);
const u = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `U${pad(a + i)}`);
const files = codes => codes.map(k => `${OK}_${k}.jpg`);
const code = name => name.match(/_([NU]\d+)\.jpg$/)[1];
const bySeq = rows => [...rows].sort((a, b) => Number(a.seq) - Number(b.seq));
const total = async () => (await sql('SELECT count(*)::int AS n FROM items'))[0].n;

tc('TC-G4-1', { input: 'พัก · N01–10 · ด่วน U01–05, U06–10 · เปิด', expected: '20 แถว QUEUED ก่อนเปิด · ผ่าน PROCESSING · seq U01–04 N01 U05–08 N02 U09–10 N03–10' }, async c => {
  await sql('DROP TABLE IF EXISTS e2e_status; CREATE TABLE e2e_status (item_id bigint, seq int, status text)');
  await sql(`CREATE OR REPLACE FUNCTION e2e_log() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN INSERT INTO e2e_status VALUES (NEW.id, NEW.seq, NEW.status); RETURN NEW; END'`);
  await sql('DROP TRIGGER IF EXISTS e2e_trg ON items; CREATE TRIGGER e2e_trg AFTER UPDATE OF status ON items FOR EACH ROW EXECUTE FUNCTION e2e_log()');
  try {
    await c.pause(true);
    c.check('ส่งปกติ 10', (await c.submit('staff1', files(n10))).status, 201);
    c.check('ส่งด่วน 5', (await c.submit('staff1', files(u(1, 5)), { urgent: true })).status, 201);
    c.check('ส่งด่วน 5 ชุดสอง', (await c.submit('staff1', files(u(6, 10)), { urgent: true })).status, 201);
    const box = await sql(`SELECT count(DISTINCT b.id)::int AS batches, count(*)::int AS items, count(*) FILTER (WHERE i.status='QUEUED' AND i.seq IS NULL AND i.attempts=0)::int AS waiting,
      count(*) FILTER (WHERE i.received_at=b.received_at AND i.unit=b.unit AND i.urgent=b.urgent AND u.username='staff1')::int AS linked FROM items i JOIN batches b ON b.id=i.batch_id JOIN users u ON u.id=b.user_id`);
    c.check('Outbox ก่อนเปิด', box[0], { batches: 3, items: 20, waiting: 20, linked: 20 });
    await c.page('staff1', '/results');
    await sleep(500);
    await c.pause(false);
    const rows = bySeq(await c.results('staff1', 20));
    c.check('seq 1–20', rows.map(r => Number(r.seq)), Array.from({ length: 20 }, (_, i) => i + 1));
    c.check('ลำดับหยิบ', rows.map(r => code(r.item)), [...u(1, 4), 'N01', ...u(5, 8), 'N02', ...u(9, 10), ...n10.slice(2)]);
    c.check('OK ครบ', rows.filter(r => r.status === 'OK').length, 20);
    const log = await sql(`SELECT count(DISTINCT item_id) FILTER (WHERE status='PROCESSING')::int AS processing, count(DISTINCT item_id) FILTER (WHERE status='OK')::int AS ok FROM e2e_status`);
    c.check('บันทึก PROCESSING และ OK ครบทุก ID', log[0], { processing: 20, ok: 20 });
  } finally {
    await sql('DROP TRIGGER IF EXISTS e2e_trg ON items; DROP FUNCTION IF EXISTS e2e_log(); DROP TABLE IF EXISTS e2e_status');
  }
});

tc('TC-G4-2', { input: 'พัก · ด่วน 5+1 · เปิดจนจบ · พัก · ปกติ 1 ด่วน 1 · เปิด', expected: 'ด่วน 6 รูปได้ seq 1–6 · ปกติได้ 7 · ด่วนใหม่ได้ 8' }, async c => {
  await c.pause(true);
  await c.submit('staff1', files(u(1, 5)), { urgent: true });
  await c.submit('staff1', files(u(6, 6)), { urgent: true });
  await c.pause(false);
  c.check('ด่วนล้วน', bySeq(await c.results('staff1', 6)).map(r => [r.seq, code(r.item)]), u(1, 6).map((k, i) => [String(i + 1), k]));
  await c.pause(true);
  await c.submit('staff1', files(['N01']));
  await c.submit('staff1', files(['U07']), { urgent: true });
  await c.pause(false);
  c.check('หลังเติม', bySeq(await c.results('staff1', 8)).slice(6).map(r => [r.seq, code(r.item)]), [['7', 'N01'], ['8', 'U07']]);
});

tc('TC-G5-1', { input: 'ok · fail2 · poison ในชุดเดียว แล้วส่ง poison ใหม่', expected: 'OK/1 · WARN/3 · ERROR/3 รวม 7 คำขอ ไม่มีครั้งที่ 4 · แถวใหม่ QUEUED/0 · ขอบ 60 s' }, async c => {
  const names = [`${OK}_ok.jpg`, `${WARN}_fail2.jpg`, `${POISON}.jpg`];
  const from = logLines().length;
  c.check('ส่งชุด', (await c.submit('staff1', names)).status, 201);
  const rows = await c.results('staff1', 3);
  const of = n => rows.find(r => r.item === n);
  c.check('ผล/จำนวนครั้ง', names.map(n => `${of(n).status}/${of(n).attempts}`), ['OK/1', 'WARN/3', 'ERROR/3']);
  await sleep(1500);
  const lines = logLines().slice(from).filter(l => l.uri === '/v1/detect');
  c.check('สถานะในล็อก NGINX', lines.map(l => l.status).sort(), [200, 200, 500, 500, 500, 500, 500]);
  const tries = await sql(`SELECT i.filename, i.seq, json_agg(a.http_status ORDER BY a.attempt_no) AS http, json_agg(a.x_request_id) AS ids FROM attempts a JOIN items i ON i.id=a.item_id GROUP BY i.id ORDER BY i.id`);
  c.check('HTTP ต่อรูป', tries.map(t => t.http), [[200], [500, 500, 200], [500, 500, 500]]);
  c.check('request ID ทุกครั้งพบในล็อก', tries.flatMap(t => t.ids).every(id => lines.some(l => l.id === id)), true);
  c.check('seq ต่อรูปคงเดิม', tries.map(t => String(t.seq)), names.map(n => of(n).seq));
  await c.pause(true);
  c.check('ส่ง poison ใหม่', (await c.submit('staff1', [names[2]])).status, 201);
  const poison = (await c.items()).filter(i => i.filename === names[2]);
  c.check('แถวใหม่และแถวเก่า', poison.map(i => [i.status, i.attempts, i.seq === null]), [['QUEUED', 0, true], ['ERROR', 3, false]]);
  c.check('ID ต่างกัน', poison[0].id !== poison[1].id, true);
  // The mock clock step: the deployed decision function, run inside the web container.
  const script = `import('/app/lib/rules.js').then(({attemptOutcome:f})=>{const g={P:5,NH:0,NM:0,NV:0};const o=(attempt,elapsedMs,answer)=>f({attempt,httpStatus:200,elapsedMs,answer});
    console.log(JSON.stringify([[59999,60000,60001].map(t=>o(1,t,g)),[1,2,3].map(a=>o(a,10,undefined)),[1,2,3].map(a=>o(a,10,{...g,P:1000}))]))})`;
  const out = JSON.parse((await compose('exec', '-T', 'web', 'node', '-e', script)).trim());
  c.check('ฟังก์ชันตัดสิน 59,999 / 60,000 / 60,001 ms', out[0], ['OK', 'OK', 'PROCESSING']);
  c.check('ฟังก์ชันตัดสิน ไม่มี answer 3 ครั้ง', out[1], ['PROCESSING', 'PROCESSING', 'ERROR']);
  c.check('ฟังก์ชันตัดสิน P=1000 3 ครั้ง', out[2], ['PROCESSING', 'PROCESSING', 'ERROR']);
});

const queueAt = async (c, q) => { // split over both sites
  await c.reset();
  await c.pause(true);
  const half = Math.ceil(q / 2);
  for (const [user, n] of [['staff1', half], ['staff2', q - half]]) {
    const names = many(n, `${OK}_Q`);
    for (let i = 0; i < n; i += 30) {
      const r = await c.send(user, names.slice(i, i + 30));
      if (r.status !== 201) throw new Error(`queue fill: ${r.status}`);
    }
  }
};
const pendingShown = async c => {
  const page = await c.page('admin1', '/telemetry');
  await sleep(300);
  return Number(await page.getByTestId('telemetry-pending').innerText());
};

tc('TC-G6-1', { input: 'พัก · ปกติ 198 (U1 100, U2 98) · +1 +1 +1 · ด่วน 5 · +1', expected: '199, 200 รับ · เกินได้ 429 Retry-After 60 สองครั้ง · ด่วนรับ · Q=200 รวม 205' }, async c => {
  await c.pause(true);
  for (const [user, n] of [['staff1', 100], ['staff2', 98]]) for (let i = 0; i < n; i += 30) await c.send(user, many(Math.min(30, n - i), `${OK}_Q`, i + 1));
  c.check('Q เริ่มต้น', await pendingShown(c), 198);
  for (const q of [199, 200]) {
    c.check(`รับจน Q=${q}`, (await c.submit('staff1', [`${OK}_${q}.jpg`])).status, 201);
    c.check(`telemetry-pending ${q}`, await pendingShown(c), q);
  }
  const over = async label => {
    const r = await c.submit('staff1', [`${OK}_over.jpg`]);
    c.check(label, [r.status, r.code, r.retry, r.body.error?.retry_after], [429, 'G6_QUEUE_FULL', '60', 60]);
    c.check(`${label}: มีข้อความ`, r.text.length > 0, true);
  };
  await over('เกินครั้งแรก');
  c.check('ด่วน 5', (await c.submit('staff1', files(u(1, 5)), { urgent: true })).status, 201);
  await over('เกินครั้งที่สอง');
  c.check('Q สุดท้าย', await pendingShown(c), 200);
  c.check('จำนวนแถว', await total(), 205);
  // PROCESSING also counts: 199 QUEUED + 1 PROCESSING with a live lease.
  await sql(`UPDATE items SET status='PROCESSING', lease_until=now()+interval '1 hour' WHERE id=(SELECT min(id) FROM items WHERE NOT urgent)`);
  c.check('Q เมื่อ QUEUED 199 + PROCESSING 1', await pendingShown(c), 200);
  await over('เกินเมื่อมี PROCESSING 1');
  c.check('จำนวนแถวคงเดิม', await total(), 205);
  await sql(`UPDATE items SET status='QUEUED', lease_until=NULL WHERE status='PROCESSING'`);
});

tc('TC-G6-2', { input: 'Q=199 ส่ง 2 · Q=200 ส่ง 7,8,9,15,16,17,23,24,25,30', expected: '429 ทุกครั้ง · รอ 60 · แล้ว 60,60,120,120,120,180,180,180,240,240' }, async c => {
  await queueAt(c, 199);
  const over = async (n, wait, q) => {
    const r = await c.submit('staff1', many(n, `${OK}_over`));
    c.check(`Q=${q} n=${n}`, [r.status, r.code, r.retry, r.body.error?.retry_after], [429, 'G6_QUEUE_FULL', String(wait), wait]);
  };
  await over(2, 60, 199);
  c.check('Q คง 199', await pendingShown(c), 199);
  c.check('เติมอีก 1', (await c.submit('staff1', [`${OK}_last.jpg`])).status, 201);
  for (const [n, wait] of [[7, 60], [8, 60], [9, 120], [15, 120], [16, 120], [17, 180], [23, 180], [24, 180], [25, 240], [30, 240]]) await over(n, wait, 200);
  c.check('Q คง 200', await pendingShown(c), 200);
  c.check('จำนวนแถว', await total(), 200);
});

tc('TC-G6-3', { input: 'Q=180 · staff1 และ staff2 ส่งปกติ 15 พร้อมกัน', expected: '201 หนึ่งชุด · 429 รอ 120 หนึ่งชุด · Q=195 เพิ่ม 1 batch 15 items' }, async c => {
  await queueAt(c, 180);
  const pages = {};
  for (const user of ['staff1', 'staff2']) {
    pages[user] = await c.page(user, '/submit');
    await pages[user].getByTestId('submit-files').setInputFiles(many(15, `${OK}_race`).map(n => c.file(n)));
  }
  const before = (await sql('SELECT max(id)::int AS id, count(*)::int AS n FROM batches'))[0];
  const sent = await Promise.all(Object.entries(pages).map(async ([user, page]) => {
    const [r] = await Promise.all([page.waitForResponse(x => x.url().endsWith('/api/batches')), page.getByTestId('submit-send').click()]);
    return { user, status: r.status(), retry: r.headers()['retry-after'] ?? null };
  }));
  await sleep(500);
  await c.page('staff1');
  await sleep(500);
  c.check('ผลสองชุด', sent.map(s => [s.status, s.retry]).sort((a, b) => a[0] - b[0]), [[201, null], [429, '120']]);
  const winner = sent.find(s => s.status === 201)?.user === 'staff1' ? 'U1' : 'U2';
  const added = await sql(`SELECT b.unit, count(i.id)::int AS n FROM batches b JOIN items i ON i.batch_id=b.id WHERE b.id > ${before.id} GROUP BY b.id, b.unit`);
  c.check('แถวใหม่เป็นของไซต์ที่ชนะ', added, [{ unit: winner, n: 15 }]);
  c.check('Q', await pendingShown(c), 195);
});

tc('TC-LIST-1', { input: '9 × 30 แล้ว 29, 1, 1 รูป', expected: 'เห็น 299, 300, 301 แถวในหน้าเดียว ใหม่สุดบน seq 1–301 ไม่ซ้ำไม่ขาด' }, async c => {
  let n = 0;
  for (const size of [...Array(9).fill(30), 29, 1, 1]) {
    const names = many(size, `${OK}_L`, n + 1);
    if (size === 30) await c.send('staff1', names); else await c.submit('staff1', names);
    await c.done();
    n += size;
    if (n < 299) continue;
    const rows = await c.results('staff1', n);
    c.check(`${n}: จำนวนแถว`, rows.length, n);
    c.check(`${n}: แถวบนสุด`, rows[0].item, names.at(-1));
    c.check(`${n}: ชื่อครบไม่ซ้ำ`, new Set(rows.map(r => r.item)).size, n);
    const page = await c.page('staff1');
    await page.mouse.wheel(0, 200_000);
    await sleep(400);
    if (n === 301) c.check('seq 1–301', rows.map(r => Number(r.seq)).sort((a, b) => a - b), Array.from({ length: 301 }, (_, i) => i + 1));
  }
});
