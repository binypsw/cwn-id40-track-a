import { readFileSync } from 'node:fs';
import { sleep, sql } from '../lib/env.mjs';
import { ALERT, INVALID, OK, POISON, WARN, many, tc } from '../lib/fixture.mjs';

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date());
const brief = r => [r.total, r.nOk, r.nWarn, r.nAlert, r.nInvalid, r.nError, r.okRate, r.alert].join(' ');
const history = file => sql(`SELECT o.old_status, o.new_status, o.reason, u.username FROM overrides o JOIN items i ON i.id=o.item_id JOIN users u ON u.id=o.user_id WHERE i.filename='${file}' ORDER BY o.id`);
// The numbers on screen must equal the attributes, and red must be visible.
const screen = (c, label, r) => c.check(`${label}: ตัวเลขและสีบนจอตรง attribute`,
  [r.cells.slice(1, 7).join(' '), r.cells[7].split(' ')[0], r.red], [[r.total, r.nOk, r.nWarn, r.nAlert, r.nInvalid, r.nError].join(' '), r.okRate, r.alert === 'red']);
const row = async (c, name) => (await c.rows(await c.page('reviewer1'))).find(r => r.item === name);

tc('TC-G8-1', { input: 'WARN → OK: ช่องว่าง · “ผ่าน” · 9 ตัว · 9 code points มีอีโมจิ · 10 ตัว แล้ว → ALERT 11 ตัว', expected: 'สี่ครั้งแรก 400 ไม่เปลี่ยน · สองครั้งหลัง 200 ประวัติ WARN → OK → ALERT ค่าเดิม WARN' }, async c => {
  const name = `${WARN}.jpg`;
  await c.submit('staff1', [name]);
  await c.results('reviewer1', 1);
  const page = await c.page('reviewer1');
  for (const reason of ['          ', 'ผ่าน', ' 123456789 ', '12345678😀']) {
    const r = await c.override(page, name, 'OK', reason);
    c.check(`เหตุผล “${reason}”`, [r.code, (r.error ?? '').length > 0], [400, true]);
  }
  await page.reload();
  c.check('หลังปฏิเสธ', [(await row(c, name)).status, (await history(name)).length], ['WARN', 0]);
  c.check('10 ตัวอักษร', (await c.override(page, name, 'OK', ' 1234567890 ')).code, 200);
  await sleep(500);
  c.check('สถานะหลังแก้ครั้งแรก', (await row(c, name)).status, 'OK');
  c.check('11 ตัวอักษร', (await c.override(page, name, 'ALERT', '12345678901')).code, 200);
  await page.reload();
  await sleep(500);
  const r = await row(c, name);
  c.check('สถานะและค่าเดิม', [r.status, r.originalStatus], ['ALERT', 'WARN']);
  c.check('ประวัติ', await history(name), [
    { old_status: 'WARN', new_status: 'OK', reason: '1234567890', username: 'reviewer1' },
    { old_status: 'OK', new_status: 'ALERT', reason: '12345678901', username: 'reviewer1' }]);
  const text = await page.getByTestId('override-history').innerText();
  c.check('หน้าจอมีผู้แก้ เวลา และเหตุผล', [/reviewer1/.test(text), /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(text), /12345678901/.test(text)], [true, true, true]);
});

tc('TC-G8-2', { input: '“12345678ก้”: OK → WARN → ALERT → INVALID → OK · ปลายทาง ERROR · รายการ QUEUED · ERROR → OK', expected: '200 สี่ครั้ง · 400 · 409 ไม่มีประวัติเพิ่ม · ERROR แก้ได้และอัตรา NA → 100.0' }, async c => {
  const name = `${OK}.jpg`, reason = '12345678ก้';
  await c.submit('staff1', [name]);
  await c.results('reviewer1', 1);
  const page = await c.page('reviewer1');
  for (const to of ['WARN', 'ALERT', 'INVALID', 'OK']) {
    c.check(`แก้เป็น ${to}`, (await c.override(page, name, to, reason)).code, 200);
    await sleep(300);
  }
  c.check('ประวัติ 4 แถว', (await history(name)).map(h => `${h.old_status}>${h.new_status}`), ['OK>WARN', 'WARN>ALERT', 'ALERT>INVALID', 'INVALID>OK']);
  const id = (await c.items())[0].id;
  const toError = await c.api('reviewer1', 'POST', `/api/items/${id}/override`, { data: { status: 'ERROR', reason } });
  c.check('ปลายทาง ERROR', toError.status, 400);
  await c.pause(true);
  await c.send('staff1', [`${OK}_wait.jpg`]);
  await page.reload();
  c.check('รายการ QUEUED', (await c.override(page, `${OK}_wait.jpg`, 'WARN', reason)).code, 409);
  c.check('ไม่มีประวัติเพิ่ม', (await sql('SELECT count(*)::int AS n FROM overrides'))[0].n, 4);
  // Review addition: one ERROR image, alone on its site.
  await c.reset();
  await c.send('staff2', [`${POISON}.jpg`]);
  await c.results('reviewer1', 1);
  c.check('ก่อนแก้ ERROR', brief((await c.report()).U2), '1 0 0 0 0 1 NA none');
  await c.page('reviewer1', '/results');
  c.check('แก้ ERROR → OK', (await c.override(page, `${POISON}.jpg`, 'OK', '1234567890')).code, 200);
  await sleep(300);
  const r = await row(c, `${POISON}.jpg`);
  c.check('สถานะและค่าเดิม', [r.status, r.originalStatus], ['OK', 'ERROR']);
  c.check('ประวัติ ERROR → OK', (await history(`${POISON}.jpg`)).map(h => `${h.old_status}>${h.new_status}`), ['ERROR>OK']);
  c.check('หลังแก้ ERROR', brief((await c.report()).U2), '1 1 0 0 0 0 100.0 none');
});

// Unfinished rows: one QUEUED, one PROCESSING with a live lease, dispatcher paused.
async function addUnfinished(c) {
  await c.pause(true);
  await c.send('staff1', [`${OK}_q.jpg`, `${OK}_p.jpg`]);
  await sql(`UPDATE items SET status='PROCESSING', lease_until=now()+interval '1 hour' WHERE filename='${OK}_p.jpg'`);
  const left = await sql(`SELECT status FROM items WHERE status IN ('QUEUED','PROCESSING') ORDER BY status`);
  c.check('มี PROCESSING และ QUEUED ค้าง', left.map(r => r.status), ['PROCESSING', 'QUEUED']);
}
const clearUnfinished = () => sql(`DELETE FROM items WHERE status IN ('QUEUED','PROCESSING')`);

tc('TC-G9-1', { input: 'ว่าง · INVALID 3 + ERROR 1 · OK 1 · WARN 1 · OK 1 + ALERT 1 พร้อมรายการค้าง 2', expected: 'total 0,4,1,1,2 · NA, NA, 100.0, 0.0, 50.0 · แดงสองชุดท้าย' }, async c => {
  const sets = [
    ['ว่าง', [], '0 0 0 0 0 0 NA none'],
    ['INVALID 3 + ERROR 1', [...many(3, INVALID), `${POISON}.jpg`], '4 0 0 0 3 1 NA none'],
    ['OK 1', [`${OK}.jpg`], '1 1 0 0 0 0 100.0 none'],
    ['WARN 1', [`${WARN}.jpg`], '1 0 1 0 0 0 0.0 red'],
    ['OK 1 + ALERT 1', [`${OK}.jpg`, `${ALERT}.jpg`], '2 1 0 1 0 0 50.0 red'],
  ];
  for (const [label, names, want] of sets) {
    await c.reset();
    if (names.length) { await c.send('staff1', names); await c.done(); }
    await addUnfinished(c);
    const r = await c.report();
    c.check(label, brief(r.U1), want);
    c.check(`${label}: U2`, brief(r.U2), '0 0 0 0 0 0 NA none');
    screen(c, label, r.U1);
    await clearUnfinished();
  }
  c.check('วันที่เริ่มต้น', await (await c.page('reviewer1')).getByTestId('report-date').inputValue(), today());
});

const mix = (ok, warn) => [...many(ok, OK), ...many(warn, WARN)];
tc('TC-G9-2', { input: 'OK/D = 63/71 · 71/80 · 79/89 · 188/209 ที่เหลือ WARN', expected: '88.7 red · 88.8 red · 88.8 red · 90.0 none' }, async c => {
  for (const [ok, d, rate, flag] of [[63, 71, '88.7', 'red'], [71, 80, '88.8', 'red'], [79, 89, '88.8', 'red'], [188, 209, '90.0', 'none']]) {
    await c.reset();
    await c.fill('staff1', mix(ok, d - ok));
    await c.done();
    const r = (await c.report()).U1;
    c.check(`${ok}/${d}`, brief(r), `${d} ${ok} ${d - ok} 0 0 0 ${rate} ${flag}`);
    screen(c, `${ok}/${d}`, r);
  }
});

tc('TC-G9-3', { input: 'OK, WARN, ALERT รับเวลา UTC 2026-12-22 16:59:59.999, 17:00:00.000, 17:00:00.001', expected: 'วันที่ 22 มี OK 1 (100.0 → แก้แล้ว WARN 0.0) · วันที่ 23 มี WARN 1 + ALERT 1 (0.0)' }, async c => {
  const at = { [`${OK}.jpg`]: '16:59:59.999', [`${WARN}.jpg`]: '17:00:00.000', [`${ALERT}.jpg`]: '17:00:00.001' };
  for (const name of Object.keys(at)) await c.send('staff1', [name]);
  await c.done();
  for (const [name, time] of Object.entries(at)) {
    await sql(`UPDATE batches SET received_at='2026-12-22T${time}Z' WHERE id=(SELECT batch_id FROM items WHERE filename='${name}')`);
    await sql(`UPDATE items SET received_at='2026-12-22T${time}Z' WHERE filename='${name}'`);
  }
  const stored = await sql(`SELECT to_char(i.received_at AT TIME ZONE 'UTC','HH24:MI:SS.MS') AS t, i.received_at=b.received_at AS same FROM items i JOIN batches b ON b.id=i.batch_id ORDER BY i.id`);
  c.check('เวลาใน batches และ items', stored, Object.values(at).map(t => ({ t, same: true })));
  const page = await c.page('reviewer1', '/report');
  await page.getByTestId('report-date').fill('2026-12-22');
  await page.waitForURL('**/report?date=2026-12-22');
  await sleep(500);
  let r = await c.report('2026-12-22');
  c.check('22 ก่อนแก้', brief(r.U1), '1 1 0 0 0 0 100.0 none');
  c.check('22 U2', brief(r.U2), '0 0 0 0 0 0 NA none');
  r = await c.report('2026-12-23');
  c.check('23 ก่อนแก้', brief(r.U1), '2 0 1 1 0 0 0.0 red');
  await c.page('reviewer1', '/results');
  c.check('แก้ OK → WARN', (await c.override(page, `${OK}.jpg`, 'WARN', '1234567890')).code, 200);
  c.check('22 หลังแก้', brief((await c.report('2026-12-22')).U1), '1 0 1 0 0 0 0.0 red');
  r = await c.report('2026-12-23');
  c.check('23 หลังแก้', brief(r.U1), '2 0 1 1 0 0 0.0 red');
  c.check('23 U2', brief(r.U2), '0 0 0 0 0 0 NA none');
});

tc('TC-G10-1', { input: '(OK,WARN) = (62,7) · (9,1) · (82,9) · (8,2) แล้วแก้ WARN 1 เป็น OK', expected: '89.9 red · 90.0 none · 90.1 none · 80.0 red → 90.0 none total 10' }, async c => {
  for (const [ok, warn, rate, flag] of [[62, 7, '89.9', 'red'], [9, 1, '90.0', 'none'], [82, 9, '90.1', 'none'], [8, 2, '80.0', 'red']]) {
    await c.reset();
    await c.fill('staff1', mix(ok, warn));
    await c.done();
    const r = (await c.report()).U1;
    c.check(`${ok},${warn}`, brief(r), `${ok + warn} ${ok} ${warn} 0 0 0 ${rate} ${flag}`);
    screen(c, `${ok},${warn}`, r);
  }
  const page = await c.page('reviewer1', '/results');
  c.check('แก้ WARN 1 รูป', (await c.override(page, `${WARN}_001.jpg`, 'OK', '1234567890')).code, 200);
  c.check('หลังแก้', brief((await c.report()).U1), '10 9 1 0 0 0 90.0 none');
});

tc('TC-G11-1', { input: 'วันไทย 2026-12-23: U1 OK 9 WARN 1 INVALID 5 ERROR 2 · U2 ว่าง · คลิกดาวน์โหลด', expected: 'sitegate-report-2026-12-23.csv หัวและสองแถวตรงแผนและตรง DOM' }, async c => {
  await c.send('staff1', [...many(9, OK), `${WARN}.jpg`, ...many(5, INVALID), ...many(2, POISON)]);
  await c.done();
  await sql(`UPDATE batches SET received_at='2026-12-23T05:00:00Z'`);
  await sql(`UPDATE items SET received_at='2026-12-23T05:00:00Z'`);
  const dom = await c.report('2026-12-23');
  const page = await c.page('reviewer1');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-export-csv').click()]);
  await sleep(500);
  c.check('ชื่อไฟล์', download.suggestedFilename(), 'sitegate-report-2026-12-23.csv');
  const lines = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  c.check('เนื้อหา CSV', lines, ['date,unit,total,ok,warn,alert,invalid,error,ok_rate', '2026-12-23,U1,17,9,1,0,5,2,90.0', '2026-12-23,U2,0,0,0,0,0,0,NA']);
  for (const [i, unit] of ['U1', 'U2'].entries()) {
    const d = dom[unit];
    c.check(`${unit}: CSV ตรง DOM`, lines[i + 1], ['2026-12-23', unit, d.total, d.nOk, d.nWarn, d.nAlert, d.nInvalid, d.nError, d.okRate].join(','));
    c.check(`${unit}: สี`, d.alert, 'none');
  }
});
