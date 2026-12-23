import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HW, OUT, PASSWORD, TAG, sleep, sql } from '../lib/env.mjs';
import { ALERT, OK, WARN, many, tc } from '../lib/fixture.mjs';

const counts = async () => (await sql(`SELECT (SELECT count(*) FROM batches)::int AS batches, (SELECT count(*) FROM items)::int AS items,
  (SELECT count(*) FROM item_blobs)::int AS blobs, (SELECT count(*) FROM overrides)::int AS overrides`))[0];

// Accepted: 201, n new rows, all final OK. Rejected: 400, message shown, nothing stored.
async function accepted(c, label, files, urgent = false) {
  await c.reset();
  const r = await c.submit('staff1', files, { urgent });
  c.check(`${label}: HTTP`, r.status, 201);
  c.check(`${label}: จำนวนที่รับ`, r.body.n, files.length);
  const rows = await c.results('staff1', files.length);
  c.check(`${label}: OK ครบ`, rows.filter(x => x.status === 'OK').length, files.length);
  c.check(`${label}: data-urgent=${urgent}`, rows.filter(x => x.urgent === String(urgent) && x.unit === 'U1').length, files.length);
  c.check(`${label}: ชื่อครบ`, rows.map(x => x.item).sort(), files.map(f => f.name ?? f).sort());
}
async function rejected(c, label, files, code, urgent = false) {
  await c.reset();
  const before = await counts();
  const r = await c.submit('staff1', files, { urgent });
  c.check(`${label}: HTTP และรหัส`, [r.status, r.code], [400, code]);
  c.check(`${label}: มีข้อความใน submit-error`, r.text.length > 0, true);
  c.check(`${label}: แถวใน batches, items, blobs`, await counts(), before);
  c.check(`${label}: แถวในหน้าผล`, (await c.items('staff1')).length, 0);
}

tc('TC-BOOT-1', { input: 'สามคำสั่งเปิดระบบ แล้วเปิด 5 หน้า', expected: 'health 200 ใน 600 s · .env.example มีอยู่ · build-stamp ครบ 5 หน้า ตรง tag, mock, HEAD 7 ตัว และเวลา UTC ใหม่' }, async c => {
  const boot = JSON.parse(readFileSync(path.join(OUT, 'boot.json'), 'utf8'));
  c.check('มี hw/app/.env.example (คำสั่ง cp ใช้ได้)', boot.env_example, true);
  c.check('health พร้อมภายใน 600 s หลัง compose up', boot.health_after_s <= 600, true);
  const health = await c.api(null, 'GET', '/api/health');
  c.check('GET /api/health', [health.status, health.body], [200, { status: 'ok' }]);
  let head = 'ไม่มี git HEAD';
  try { head = execFileSync('git', ['-C', HW, 'rev-parse', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().slice(0, 7); } catch { /* no repository */ }
  const read = p => p.getByTestId('build-stamp').evaluate(e => ({ ...e.dataset, text: e.innerText }));
  const visits = [['staff1', '/submit'], ['reviewer1', '/results'], ['reviewer1', '/report'], ['admin1', '/telemetry']];
  const login = await (await c.context('anonymous')).newPage();
  await login.goto('/login');
  await c.cam.show(login);
  await sleep(500);
  const stamps = [['/login', await read(login)]];
  for (const [user, url] of visits) {
    const page = await c.page(user, url);
    await sleep(500);
    stamps.push([url, await read(page)]);
    if (url === '/telemetry') {
      await sleep(1100);
      await page.reload();
      const again = await read(page);
      c.check('เวลา UTC ใหม่กว่าเดิมหลังโหลดซ้ำ', Date.parse(again.utc) > Date.parse(stamps.at(-1)[1].utc), true);
    }
  }
  for (const [url, s] of stamps) {
    c.check(`${url}: tag และโหมด`, [s.tag, s.aiMode], [TAG, 'mock']);
    c.check(`${url}: commit`, s.commit, head);
    c.check(`${url}: เวลาเซิร์ฟเวอร์ห่างไม่เกิน 60 s`, Math.abs(Date.now() - Date.parse(s.utc)) < 60_000 && /Z$/.test(s.utc), true);
  }
});

tc('TC-AUTH-1', { input: 'staff1 รหัสผิด แล้วล็อกอินครบ 4 บัญชี · gate.jpg', expected: '401 + login-error · 200 ทั้ง 4 ไปหน้าตามบทบาท · gate.jpg OK' }, async c => {
  const login = async (user, password) => {
    const ctx = await c.context(user);
    const page = ctx.pages()[0] ?? await ctx.newPage();
    await page.goto('/login');
    await c.cam.show(page);
    await page.getByTestId('login-username').fill(user);
    await page.getByTestId('login-password').fill(password);
    await sleep(250);
    const [r] = await Promise.all([page.waitForResponse(x => x.url().endsWith('/api/auth/login')), page.getByTestId('login-submit').click()]);
    return { page, status: r.status() };
  };
  const wrong = await login('staff1', 'wrong-password');
  c.check('รหัสผิด: HTTP', wrong.status, 401);
  await wrong.page.getByTestId('login-error').waitFor();
  c.check('รหัสผิด: login-error', (await wrong.page.getByTestId('login-error').innerText()).length > 0, true);
  await sleep(500);
  c.check('รหัสผิด: ไม่มี session', (await (await c.context('staff1')).request.get('/api/items')).status(), 401);
  for (const [user, home] of [['staff1', '/submit'], ['staff2', '/submit'], ['reviewer1', '/results'], ['admin1', '/telemetry']]) {
    const { page, status } = await login(user, PASSWORD);
    await page.waitForURL(`**${home}`);
    await sleep(400);
    c.check(`${user}: HTTP และหน้าแรก`, [status, new URL(page.url()).pathname], [200, home]);
  }
  const r = await c.submit('staff1', ['gate.jpg']);
  c.check('ส่ง gate.jpg', r.status, 201);
  c.check('gate.jpg', (await c.results('staff1', 1))[0].status, 'OK');
});

tc('TC-RBAC-1', { input: 'gate_U1.jpg (staff1) · gate_U2.jpg (staff2)', expected: 'staff เห็น 1 รูปของตน ไม่มีปุ่มแก้ · reviewer เห็น 2 ไซต์พร้อมปุ่ม · admin อ่านผลไม่ได้' }, async c => {
  for (const [user, name] of [['staff1', 'gate_U1.jpg'], ['staff2', 'gate_U2.jpg']]) c.check(`${user} ส่ง`, (await c.submit(user, [name])).status, 201);
  await c.done();
  for (const [user, unit] of [['staff1', 'U1'], ['staff2', 'U2']]) {
    const rows = await c.results(user, 1);
    c.check(`${user} หน้าผล`, rows.map(r => [r.item, r.unit]), [[`gate_${unit}.jpg`, unit]]);
    c.check(`${user} ปุ่ม override-open`, await (await c.page(user)).getByTestId('override-open').count(), 0);
    c.check(`${user} GET /api/items`, (await c.items(user)).map(i => i.unit), [unit]);
  }
  const rows = await c.results('reviewer1', 2);
  c.check('reviewer1 เห็นไซต์', rows.map(r => r.unit).sort(), ['U1', 'U2']);
  c.check('reviewer1 ปุ่ม override-open', await (await c.page('reviewer1')).getByTestId('override-open').count(), 2);
  c.check('reviewer1 GET /api/items', (await c.items()).length, 2);
  const admin = await c.page('admin1', '/results');
  await sleep(500);
  c.check('admin1 เปิด /results', new URL(admin.url()).pathname, '/login');
  c.check('admin1 GET /api/items', (await c.api('admin1', 'GET', '/api/items')).status, 403);
});

tc('TC-RBAC-2', { input: '5 หน้าและ 6 API × staff1, staff2, reviewer1, admin1, ไม่มี session', expected: 'ตรงตารางสิทธิ์ · ผิดบทบาท 403 · ไม่มี session 401 · การปฏิเสธไม่เปลี่ยนข้อมูล' }, async c => {
  const allow = { staff1: ['submit', 'results'], staff2: ['submit', 'results'], reviewer1: ['results', 'override', 'report'], admin1: ['telemetry'], none: [] };
  await c.send('staff1', [`${WARN}_a.jpg`]);
  await c.send('staff2', [`${WARN}_b.jpg`]);
  const items = await c.done();
  const id = items.find(i => i.unit === 'U1').id;
  for (const who of Object.keys(allow)) {
    const user = who === 'none' ? null : who;
    for (const action of ['submit', 'results', 'report', 'telemetry']) {
      let page;
      if (user) page = await c.page(user, `/${action}`);
      else { const ctx = await c.context('anonymous'); page = ctx.pages()[0] ?? await ctx.newPage(); await page.goto(`/${action}`); await c.cam.show(page); }
      await sleep(120);
      c.check(`${who} หน้า /${action}`, new URL(page.url()).pathname, allow[who].includes(action) ? `/${action}` : '/login');
    }
    const calls = [
      ['submit', () => (user ? c.send(user, [`${OK}_${who}.jpg`]) : c.api(null, 'POST', '/api/batches', { multipart: { urgent: 'false', files: c.file(`${OK}.jpg`) } })), 201],
      ['results', () => c.api(user, 'GET', '/api/items'), 200],
      ['override', () => c.api(user, 'POST', `/api/items/${id}/override`, { data: { status: 'OK', reason: '1234567890' } }), 200],
      ['report', () => c.api(user, 'GET', '/api/report'), 200],
      ['report', () => c.api(user, 'GET', '/api/report/csv'), 200],
      ['telemetry', () => c.api(user, 'GET', '/api/telemetry'), 200],
    ];
    for (const [i, [action, call, good]] of calls.entries()) {
      const may = allow[who].includes(action);
      const before = may ? null : await counts();
      const r = await call();
      c.check(`${who} API ${i + 1} ${action}`, r.status, may ? good : user ? 403 : 401);
      if (!may) c.check(`${who} API ${i + 1} ${action}: ข้อมูลคงเดิม`, await counts(), before);
      if (may && action === 'results' && who.startsWith('staff')) c.check(`${who} เห็นเฉพาะไซต์ตน`, [...new Set(r.body.items.map(x => x.unit))], [who === 'staff1' ? 'U1' : 'U2']);
    }
  }
  c.check('ประวัติแก้ผลทั้งหมด (reviewer1 เท่านั้น)', (await counts()).overrides, 1);
});

tc('TC-API-1', { input: 'reset และ paused โดยไม่มี key, key ผิด, key ถูก', expected: 'ผิด 403 สถานะคงเดิม · ถูก 200 ล้างผล ประวัติ รายงาน ตัวนับ คงบัญชี เลขเริ่ม 1' }, async c => {
  await c.submit('staff1', [`${WARN}.jpg`]);
  await c.done();
  const review = await c.page('reviewer1', '/results');
  c.check('แก้ผล 1 ครั้ง', (await c.override(review, `${WARN}.jpg`, 'OK', '1234567890')).code, 200);
  await c.pause(true);
  await c.send('staff1', [`${OK}_wait.jpg`]);
  const before = await counts();
  for (const key of [null, 'wrong-key']) {
    c.check(`reset key=${key}`, (await c.testApi('/api/test/reset', {}, key)).status, 403);
    c.check(`paused=false key=${key}`, (await c.testApi('/api/test/dispatcher', { paused: false }, key)).status, 403);
  }
  await sleep(1200);
  c.check('ข้อมูลคงเดิม', await counts(), before);
  c.check('Dispatcher ยังหยุด', (await c.api('admin1', 'GET', '/api/telemetry')).body.paused, true);
  c.check('รูปที่รอยัง QUEUED', (await c.items()).find(i => i.filename.includes('wait')).status, 'QUEUED');
  c.check('reset ด้วย key ถูก', (await c.testApi('/api/test/reset', {})).status, 200);
  c.check('หลัง reset', await counts(), { batches: 0, items: 0, blobs: 0, overrides: 0 });
  const t = (await c.api('admin1', 'GET', '/api/telemetry')).body;
  c.check('เปิดคิวเอง เลขและตัวนับเป็นศูนย์', [t.paused, t.last_seq, t.upstreams.length], [false, 0, 0]);
  const report = await c.report();
  c.check('รายงานว่าง', [report.U1.total, report.U2.total], ['0', '0']);
  for (const user of ['staff1', 'staff2', 'reviewer1', 'admin1']) {
    const r = await c.api(null, 'POST', '/api/auth/login', { data: { username: user, password: PASSWORD } });
    c.check(`${user} ล็อกอินใหม่ได้`, r.status, 200);
  }
  await c.submit('staff1', [`${OK}_new.jpg`]);
  const rows = await c.results('staff1', 1);
  c.check('รายการใหม่ seq และสถานะ', [rows[0].seq, rows[0].status], ['1', 'OK']);
});

tc('TC-G1-1', { input: 'ปกติ 0, 1, 2, 29, 30, 31 รูป', expected: '0 และ 31 ปฏิเสธ G1_BATCH_SIZE · ที่เหลือรับและ OK ครบ' }, async c => {
  await rejected(c, '0 รูป', [], 'G1_BATCH_SIZE');
  for (const n of [1, 2, 29, 30]) await accepted(c, `${n} รูป`, many(n, OK));
  await rejected(c, '31 รูป', many(31, OK), 'G1_BATCH_SIZE');
});

tc('TC-G2-1', { input: 'JPG 5,242,879 · 5,242,880 · 29 รูปเล็ก + 5,242,881 ไบต์', expected: 'สองขนาดแรกรับและ OK · ชุดที่สามปฏิเสธทั้ง 30 G2_FILE_SIZE' }, async c => {
  for (const size of [5_242_879, 5_242_880]) {
    const f = c.file(`${OK}_${size}.jpg`, size);
    c.check(`ขนาดไฟล์ ${size}`, f.buffer.length, size);
    await accepted(c, `${size} ไบต์`, [f]);
  }
  const big = c.file(`${OK}_big.jpg`, 5_242_881);
  c.check('ขนาดไฟล์ 5242881', big.buffer.length, 5_242_881);
  await rejected(c, '29 + 5242881 ไบต์', [...many(29, OK), big], 'G2_FILE_SIZE');
});

tc('TC-G2-2', { input: '.jpg + .JPEG + .PNG · JPG 29 + GIF 1 · JPG ว่าง', expected: 'รับ 3 OK · G2_FILE_TYPE · G2_FILE_SIZE' }, async c => {
  await accepted(c, 'สามนามสกุล', [`${OK}_a.jpg`, `${OK}_b.JPEG`, `${OK}_c.PNG`]);
  await rejected(c, '29 JPG + GIF', [...many(29, OK), `${OK}_x.gif`], 'G2_FILE_TYPE');
  await rejected(c, 'JPG ว่าง', [c.file(`${OK}_empty.jpg`, 0)], 'G2_FILE_SIZE');
});

tc('TC-G3-1', { input: 'ด่วน 0, 1, 2, 4, 5, 6 รูป', expected: '0 → G1_BATCH_SIZE · 1, 2, 4, 5 รับ data-urgent=true · 6 → G3_URGENT_SIZE' }, async c => {
  await rejected(c, 'ด่วน 0', [], 'G1_BATCH_SIZE', true);
  for (const n of [1, 2, 4, 5]) await accepted(c, `ด่วน ${n}`, many(n, OK), true);
  await rejected(c, 'ด่วน 6', many(6, OK), 'G3_URGENT_SIZE', true);
});
