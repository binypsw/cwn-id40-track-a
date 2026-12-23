// Regression for CODE-REVIEW CR-01/02/04/08/09 on the real compose stack (mock data only: it resets the queue).
// Usage: node cr-regression.mjs   -> test/evidence/b14/cr-regression.json
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { APP, HW, PASSWORD, TEST_KEY, compose, sleep, sql, until } from '../e2e/lib/env.mjs';

const BASE = 'http://127.0.0.1:3430';
const OUT = path.join(HW, 'test/evidence/b14');
const results = [];
const check = (id, name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  results.push({ id, name, expected, actual, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${name}: ${JSON.stringify(actual)}`);
};

const testApi = (name, body) => fetch(`${BASE}/api/test/${name}`, {
  method: 'POST', headers: { 'X-Test-Key': TEST_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}),
}).then(r => r.status);
const paused = value => testApi('dispatcher', { paused: value });
const reset = async () => { const s = await testApi('reset'); if (s !== 200) throw new Error(`reset ${s}`); };
async function login(username) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) });
  if (r.status !== 200) throw new Error(`login ${username}: ${r.status}`);
  return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
}
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]);
async function submit(cookie, names, urgent = false) {
  const form = new FormData();
  for (const n of names) form.append('files', new Blob([jpg], { type: 'image/jpeg' }), `p5_nh0_nm0_nv0_${n}.jpg`);
  if (urgent) form.append('urgent', 'true');
  const r = await fetch(`${BASE}/api/batches`, { method: 'POST', headers: { cookie }, body: form });
  if (r.status !== 201) throw new Error(`submit ${names}: ${r.status} ${await r.text()}`);
}
const short = f => f.replace(/^p5_nh0_nm0_nv0_|\.jpg$/g, '');
const names = async order => (await sql(`SELECT filename FROM items ORDER BY ${order}`)).map(r => short(r.filename));
const done = n => until(`${n} final`, async () => (await sql(`SELECT count(*)::int AS n FROM items WHERE status NOT IN ('QUEUED','PROCESSING')`))[0].n === n);
const web = async env => {
  const old = {};
  for (const k of Object.keys(env)) { old[k] = process.env[k]; process.env[k] = env[k]; }
  try { await compose('up', '-d', 'web'); } finally {
    for (const k of Object.keys(env)) if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k];
  }
  await until('health', () => fetch(`${BASE}/api/health`).then(r => r.ok, () => false));
};

const s1 = await login('staff1'), s2 = await login('staff2');

// CR-08: a requeued item (seq 1) must not reset or advance the 4:1 counter.
async function requeued(id, first, setup, streak, expected) {
  await reset(); await paused(true);
  await setup();
  await sql(`UPDATE items SET seq = 1 WHERE filename LIKE '%\\_${first}.jpg'`);
  await sql(`UPDATE dispatcher_state SET last_seq = 1, urgent_streak = ${streak} WHERE id = 1`);
  await paused(false); await done(expected.length);
  check(id, `คืนคิว ${first} (seq 1) ลำดับ data-seq`, await names('seq'), expected);
}
await requeued('CR-08a', 'N1', async () => { await submit(s1, ['N1', 'N2']); await submit(s1, ['U1', 'U2', 'U3', 'U4', 'U5'], true); }, 0,
  ['N1', 'U1', 'U2', 'U3', 'U4', 'N2', 'U5']);
await requeued('CR-08b', 'U1', async () => { await submit(s1, ['N1', 'N2']); await submit(s1, ['U1', 'U2', 'U3', 'U4', 'U5'], true); await submit(s2, ['U6'], true); }, 1,
  ['U1', 'U2', 'U3', 'U4', 'N1', 'U5', 'U6', 'N2']);

// CR-01: while the oldest row is locked nothing younger may be picked.
await reset(); await paused(true);
await submit(s1, ['k0', 'k1', 'k2']);
const lock = spawn('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'sitegate', '-d', 'sitegate', '-qAt', '-c',
  `BEGIN; SELECT id FROM items WHERE filename LIKE '%\\_k0.jpg' FOR UPDATE; SELECT pg_sleep(4); COMMIT;`], { cwd: APP, stdio: 'ignore' });
const lockDone = new Promise(resolve => lock.on('exit', resolve));
await until('lock held', async () => (await sql(`SELECT 1 AS x FROM pg_stat_activity WHERE query LIKE 'BEGIN; SELECT id%' AND wait_event = 'PgSleep'`)).length === 1, 5000, 100);
await paused(false); await sleep(1500);
const held = (await sql(`SELECT 1 AS x FROM pg_stat_activity WHERE query LIKE 'BEGIN; SELECT id%' AND wait_event = 'PgSleep'`)).length;
const picked = (await sql('SELECT count(*)::int AS n FROM items WHERE seq IS NOT NULL'))[0].n;
check('CR-01', 'ล็อก k0 ยังถืออยู่ · จำนวนที่ถูกหยิบระหว่างล็อก', [held, picked], [1, 0]);
await lockDone; await done(3);
check('CR-01', 'ลำดับหลังปล่อยล็อก', await names('seq'), ['k0', 'k1', 'k2']);

// CR-09: two urgent batches interleave their ids; order must follow the batch receive time.
await reset(); await paused(true);
await sql(`CREATE OR REPLACE FUNCTION b14_delay() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF EXISTS (SELECT 1 FROM items WHERE id = NEW.item_id AND filename LIKE '%\\_A1.jpg') THEN PERFORM pg_sleep(1.5); END IF; RETURN NEW; END $$`);
await sql('CREATE TRIGGER b14_delay BEFORE INSERT ON item_blobs FOR EACH ROW EXECUTE FUNCTION b14_delay()');
try {
  const first = submit(s1, ['A1', 'A2'], true);
  await sleep(600);
  await submit(s2, ['B1'], true); await first;
} finally {
  await sql('DROP TRIGGER IF EXISTS b14_delay ON item_blobs'); await sql('DROP FUNCTION IF EXISTS b14_delay()');
}
check('CR-09', 'ลำดับ id สลับจริง (เงื่อนไขตั้งต้น)', await names('id'), ['A1', 'B1', 'A2']);
await paused(false); await done(3);
check('CR-09', 'ลำดับ data-seq', await names('seq'), ['A1', 'A2', 'B1']);

// CR-04: upstream answers PostgreSQL cannot store. A fake upstream runs inside the web container.
await reset();
const FAKE = `require('http').createServer((q,r)=>{let b='';q.on('data',d=>b+=d).on('end',()=>{const f=JSON.parse(b).filename;
const ok=x=>'{"model":"mock","raw":{"t":"'+x+'"},"answer":{"P":5,"NH":0,"NM":0,"NV":0},"infer_ms":1}';
r.writeHead(200,{'Content-Type':'application/json','X-Upstream':'127.0.0.1:8101'});
r.end(f.includes('_nul')?ok('\\\\u0000'):f.includes('_sur')?ok('\\\\ud800'):Buffer.from([0,1,2]));});}).listen(9000,'127.0.0.1')`;
try {
  await web({ AI_BASE_URL: 'http://127.0.0.1:9000' });
  await compose('exec', '-d', '-T', 'web', 'node', '-e', FAKE);
  await sleep(1000);
  await submit(s1, ['nul', 'sur', 'bad']);
  await sleep(6000);
  const rows = await sql(`SELECT i.filename, i.status, i.attempts, (SELECT count(*)::int FROM attempts a WHERE a.item_id = i.id) AS saved FROM items i ORDER BY i.id`);
  check('CR-04', 'สถานะ/ครั้งที่ส่ง/แถว attempts หลัง 6 วินาที', rows.map(r => `${short(r.filename)} ${r.status}/${r.attempts}/${r.saved}`), ['nul OK/1/1', 'sur OK/1/1', 'bad ERROR/3/3']);

  // CR-02: in gpu mode the test API stays closed even with ENABLE_TEST_API=1 and the right key.
  await web({ AI_MODE: 'gpu', ENABLE_TEST_API: '1', SEED_PASSWORD: randomBytes(12).toString('hex') });
  check('CR-02', 'gpu: pause และ reset', [await paused(true), await testApi('reset')], [404, 404]);
  check('CR-02', 'ข้อมูลยังอยู่ครบ', (await sql('SELECT count(*)::int AS n FROM items'))[0].n, 3);
} finally {
  await web({}); // back to the .env / compose defaults
}
await login('staff1'); // the mock password works again
await reset();
check('คืนระบบ', 'AI_MODE BUG_MODE AI_BASE_URL', (await compose('exec', '-T', 'web', 'printenv', 'AI_MODE', 'BUG_MODE', 'AI_BASE_URL')).trim().split('\n'), ['mock', '0', 'http://nginx:8080']);

mkdirSync(OUT, { recursive: true });
const pass = results.filter(r => r.ok).length;
writeFileSync(path.join(OUT, 'cr-regression.json'), JSON.stringify({ at: new Date().toISOString(), pass, total: results.length, results }, null, 1));
console.log(`${pass}/${results.length}`);
process.exitCode = pass === results.length ? 0 : 1;
