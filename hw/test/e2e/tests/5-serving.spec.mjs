import { TAG, compose, logLines, sleep, until } from '../lib/env.mjs';
import { OK, many, tc } from '../lib/fixture.mjs';

const A = '127.0.0.1:8101', B = '127.0.0.1:8201';
const detect = from => logLines().slice(from).filter(l => l.uri === '/v1/detect');
const upstreams = async c => {
  const page = await c.page('admin1', '/telemetry');
  await sleep(700);
  const rows = await page.getByTestId('upstream-row').evaluateAll(l => l.map(r => ({ ...r.dataset })));
  return Object.fromEntries(rows.map(r => [r.upstream, r]));
};

tc('TC-KEY-1', { input: 'POST /v1/detect ไม่มี Authorization · Bearer ผิด · ส่งผ่านเว็บ', expected: '401 สองครั้ง ไม่ถึง upstream · ผ่านเว็บ 200 และ request ID กับ upstream ตรงแถวผล' }, async c => {
  const from = logLines().length;
  const body = { item_id: 'e2e', filename: `${OK}.jpg`, mime: 'image/jpeg', image_b64: c.file(`${OK}.jpg`).buffer.toString('base64') };
  const request = (await c.context('anonymous')).request;
  const url = 'http://127.0.0.1:8080/v1/detect';
  c.check('ไม่มี Authorization', (await request.post(url, { data: body })).status(), 401);
  c.check('Bearer ผิด', (await request.post(url, { data: body, headers: { Authorization: 'Bearer wrong' } })).status(), 401);
  await sleep(1200);
  c.check('ล็อกของคำขอที่ปฏิเสธ', detect(from).map(l => [l.status, l.upstream]), [[401, '-'], [401, '-']]);
  const mid = logLines().length;
  c.check('ส่งผ่านเว็บ', (await c.submit('staff1', [`${OK}.jpg`])).status, 201);
  const [row] = await c.results('staff1', 1);
  await sleep(1200);
  c.check('ผล', row.status, 'OK');
  c.check('ล็อกตรงแถวผล', detect(mid).map(l => [l.status, l.id, l.upstream]), [[200, row.requestId, row.upstream]]);
});

tc('TC-LB-1', { input: 'ปกติ 30 รูป', expected: 'OK 30 ใน 60 s · pending 0 · upstream 8101 และ 8201 up count > 0 รวม 30 · request ID ตรงล็อกครั้งเดียว' }, async c => {
  const from = logLines().length;
  const page = await c.page('staff1', '/submit');
  const t0 = Date.now();
  c.check('ส่งชุด', (await c.submit('staff1', many(30, OK))).status, 201);
  const rows = await c.results('staff1', 30);
  const seconds = (Date.now() - t0) / 1000;
  c.check('OK ครบ', rows.filter(r => r.status === 'OK').length, 30);
  c.check(`จบภายใน 60 s (วัดได้ ${seconds.toFixed(1)} s)`, seconds <= 60, true);
  const up = await upstreams(c);
  c.check('telemetry-pending', await (await c.page('admin1')).getByTestId('telemetry-pending').innerText(), '0');
  c.check('upstream', Object.keys(up).sort(), [A, B]);
  c.check('data-state', Object.values(up).map(r => r.state), ['up', 'up']);
  c.check(`data-count > 0 ทั้งคู่ (${Object.values(up).map(r => r.count).join(', ')})`, Object.values(up).every(r => Number(r.count) > 0), true);
  c.check('data-count รวม', Object.values(up).reduce((s, r) => s + Number(r.count), 0), 30);
  await sleep(1200);
  const log = detect(from);
  c.check('บรรทัดในล็อก', log.length, 30);
  c.check('request ID 32 ตัว พบครั้งเดียว ที่อยู่ตรง', rows.filter(r => /^[0-9a-f]{32}$/.test(r.requestId) && log.filter(l => l.id === r.requestId && l.upstream === r.upstream).length === 1).length, 30);
  c.check('tag ในล็อก', [...new Set(log.map(l => l.tag))], [TAG]);
});

tc('TC-FO-1', { input: 'stop mock-ai-1 · รอ 10 s · 20 รูป · start กลับ', expected: '20/20 ไม่มี ERROR ตอบโดย 8101 · 8201 down, 8101 up · เปิดกลับแล้วทั้งคู่ตอบ' }, async c => {
  await c.submit('staff1', many(10, `${OK}_pre`));
  await c.results('staff1', 10);
  const pre = await upstreams(c);
  c.check('ก่อนหยุด สอง upstream', Object.keys(pre).sort(), [A, B]);
  try {
    await compose('stop', 'mock-ai-1');
    await sleep(10_000);
    c.check('ส่ง 20', (await c.submit('staff1', many(20, `${OK}_fo`))).status, 201);
    const rows = (await c.results('staff1', 30)).filter(r => r.item.includes('_fo_'));
    c.check('OK 20/20', rows.filter(r => r.status === 'OK').length, 20);
    c.check('ปลายทางที่ตอบเป็น 8101', rows.filter(r => r.upstream.split(', ').at(-1) === A).length, 20);
    const chains = [...new Set(rows.map(r => r.upstream))];
    c.check(`มีคำขอที่ NGINX ลอง 8201 ก่อน (${chains.join(' / ')})`, chains.some(x => x.startsWith(B)), true);
    const mid = await upstreams(c);
    c.check('สถานะระหว่างหยุด', [mid[A]?.state, mid[B]?.state], ['up', 'down']);
  } finally {
    await compose('start', 'mock-ai-1');
  }
  await until('mock-ai-1 healthy', async () => /healthy/.test(await compose('ps', 'mock-ai-1', '--format', '{{.Health}}')), 60_000, 1000);
  await sleep(10_000); // fail_timeout of NGINX
  await c.send('staff1', many(20, `${OK}_post`));
  const after = (await c.results('staff1', 50)).filter(r => r.item.includes('_post_'));
  c.check('หลังเปิดกลับ OK', after.filter(r => r.status === 'OK').length, 20);
  c.check('หลังเปิดกลับ ทั้งคู่ตอบ', [...new Set(after.map(r => r.upstream))].sort(), [A, B]);
  const up = await upstreams(c);
  c.check('สถานะหลังเปิดกลับ', [up[A]?.state, up[B]?.state], ['up', 'up']);
});
