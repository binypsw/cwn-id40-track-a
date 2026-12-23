// evidence/d4 + evidence/gif -> TEST-REPORT.md. Every number comes from the raw results;
// the diagnosis of a failure is written by hand in CAUSE and is required for each FAIL.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { GIFS, HW, OUT, TAG, compose } from './lib/env.mjs';

const json = f => JSON.parse(readFileSync(f, 'utf8'));
const planText = readFileSync(path.join(HW, 'test/TEST-PLAN.md'), 'utf8').split('## Traceability')[0];
const IDS = [...planText.matchAll(/^\| (TC-[A-Z0-9]+-\d+) \|/gm)].map(m => m[1]);
const read = dir => IDS.map(id => { const f = path.join(dir, 'results', `${id}.json`); return existsSync(f) ? json(f) : { id, result: 'BLOCKED', checks: [] }; });
const runs = read(OUT);
const RUN1 = path.join(HW, 'test/evidence/d4-run1');
const first = Object.fromEntries(read(RUN1).map(r => [r.id, r]));
const boot = json(path.join(OUT, 'boot.json'));
const gifs = Object.fromEntries(json(path.join(OUT, 'gif-check.json')).map(g => [g.id, g]));

// What is really deployed.
const buildFile = path.join(OUT, 'build.json');
if (!existsSync(buildFile)) {
  const sums = await compose('exec', '-T', 'web', 'sha256sum', '/app/lib/rules.js', '/app/dispatcher/index.js', '/app/lib/api.js');
  const env = await compose('exec', '-T', 'web', 'printenv', 'AI_MODE', 'BUG_MODE', 'ENABLE_TEST_API', 'STUDENT_TAG');
  writeFileSync(buildFile, JSON.stringify({ sha256: Object.fromEntries(sums.trim().split('\n').map(l => l.split(/\s+/).reverse())), env: env.trim().split('\n') }, null, 1));
}
const build = json(buildFile);

// Checks shown in the "actual" column (part of the name); the rest is in the raw file.
const SHOW = {
  'TC-BOOT-1': ['.env.example', 'health พร้อม', '/login: tag', '/login: commit', 'เวลา UTC ใหม่'],
  'TC-AUTH-1': ['รหัสผิด: HTTP', 'ไม่มี session', 'staff1: HTTP', 'staff2: HTTP', 'reviewer1: HTTP', 'admin1: HTTP', 'gate.jpg'],
  'TC-RBAC-1': ['หน้าผล', 'ปุ่ม override-open', 'เห็นไซต์', 'admin1 '],
  'TC-RBAC-2': ['staff1 API 3 override', 'reviewer1 API 3 override', 'admin1 API 2 results', 'none API 2 results', 'ประวัติแก้ผล'],
  'TC-API-1': ['reset key', 'paused=false key', 'หลัง reset', 'รายการใหม่'],
  'TC-G1-1': ['HTTP', 'OK ครบ'], 'TC-G2-1': ['HTTP', 'OK ครบ'], 'TC-G2-2': ['HTTP', 'OK ครบ'], 'TC-G3-1': ['HTTP', 'data-urgent'],
  'TC-G4-1': ['Outbox', 'ลำดับหยิบ', 'บันทึก PROCESSING'], 'TC-G4-2': ['ด่วนล้วน', 'หลังเติม'],
  'TC-G5-1': ['ผล/จำนวนครั้ง', 'HTTP ต่อรูป', 'แถวใหม่และแถวเก่า', '60,000'],
  'TC-G6-1': ['telemetry-pending', 'เกิน', 'ด่วน 5', 'Q สุดท้าย', 'จำนวนแถว'], 'TC-G6-2': ['Q='], 'TC-G6-3': ['ผลสองชุด', 'แถวใหม่', 'Q'],
  'TC-LIST-1': ['จำนวนแถว', 'แถวบนสุด'],
  'TC-G8-1': ['เหตุผล', 'หลังปฏิเสธ', '10 ตัวอักษร', '11 ตัวอักษร', 'สถานะและค่าเดิม'],
  'TC-G8-2': ['แก้เป็น', 'ประวัติ', 'ปลายทาง ERROR', 'รายการ QUEUED', 'หลังแก้ ERROR'],
  'TC-G9-1': ['ว่าง', 'INVALID 3', 'OK 1', 'WARN 1'], 'TC-G9-2': ['/'], 'TC-G9-3': ['22 ', '23 '], 'TC-G10-1': [',', 'หลังแก้'], 'TC-G11-1': ['ชื่อไฟล์', 'เนื้อหา CSV'],
  'TC-KEY-1': ['Authorization', 'Bearer', 'ล็อก'], 'TC-LB-1': ['OK ครบ', 'จบภายใน', 'telemetry-pending', 'data-state', 'data-count', 'บรรทัด'],
  'TC-FO-1': ['OK 20/20', 'ปลายทางที่ตอบ', 'สถานะระหว่าง', 'ทั้งคู่ตอบ', 'สถานะหลัง'],
};
const HIDE = /ตัวเลขและสีบนจอ|: U2$|มีข้อความ|จำนวนที่รับ/;
const show = v => (typeof v === 'string' ? v : JSON.stringify(v)).replace(/"/g, '').replace(/\|/g, '/');
const cut = (s, n) => ([...s].length > n ? `${[...s].slice(0, n).join('')}…` : s);
function actual(r) {
  const rule = r.checks.find(c => c.name === 'P,NH,NM,NV');
  if (rule) return `${rule.actual} → ${r.checks.find(c => c.name === 'data-status')?.actual}`;
  const picked = r.checks.filter(c => !c.ok || (SHOW[r.id]?.some(s => c.name.includes(s)) && !HIDE.test(c.name)));
  return cut(picked.map(c => `${c.name.replace(/\|/g, '/')} = ${cut(show(c.actual), 170)}`).join(' · '), 620) || '—';
}

// Diagnosis by hand: [class, cause, owner].
const CAUSE = json(new URL('./cause.json', import.meta.url));
const bangkok = iso => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso));
const count = (list, k) => list.filter(r => r.result === k).length;
const n = { PASS: count(runs, 'PASS'), FAIL: count(runs, 'FAIL'), BLOCKED: count(runs, 'BLOCKED') };
const firstList = Object.values(first);
const checks = runs.flatMap(r => r.checks);
const started = runs.map(r => r.started).filter(Boolean).sort();
const last = runs.filter(r => r.started).map(r => Date.parse(r.started) + r.seconds * 1000);
const seconds = (Math.max(...last) - Date.parse(started[0])) / 1000;
const failed = runs.filter(r => r.result !== 'PASS');
for (const r of [...failed, ...firstList.filter(f => f.result !== 'PASS')]) if (!CAUSE[r.id]) throw new Error(`no diagnosis for ${r.id}`);
const gifList = IDS.map(id => gifs[id]).filter(Boolean);
const gifOk = gifList.filter(g => g.ok && existsSync(path.join(GIFS, `${g.id}.gif`)));
const find = (id, part) => runs.find(r => r.id === id)?.checks.find(c => c.name.includes(part));
const lbSeconds = find('TC-LB-1', 'จบภายใน')?.name.match(/วัดได้ ([\d.]+)/)?.[1];

const GROUPS = [
  ['กลุ่ม 1 · ผลรายภาพ (R1–R4, G7, mock)', /^TC-(R\d|PRI|MOCK)-/], ['กลุ่ม 2 · เปิดระบบ สิทธิ์ และการรับชุด', /^TC-(BOOT|AUTH|RBAC|API|G[123])-/],
  ['กลุ่ม 3 · Outbox การลองซ้ำและเพดานคิว', /^TC-(G[456]|LIST)-/], ['กลุ่ม 4 · การแก้ผล รายงาน และ CSV', /^TC-(G8|G9|G10|G11)-/], ['กลุ่ม 5 · เส้นทางการตรวจและระบบสำรอง', /^TC-(KEY|LB|FO)-/],
];
const line = r => `| ${r.id} | ${cut((r.input ?? '—').replace(/\|/g, '/'), 160)} | ${(r.expected ?? '—').replace(/\|/g, '/')} | ${actual(r)} | ${r.checks.filter(c => c.ok).length}/${r.checks.length} | **${r.result}** | ${r.started ? bangkok(r.started).slice(11) : '—'} · ${r.seconds?.toFixed(1) ?? '—'} s | [GIF](../evidence/gif/${r.id}.gif) · [ผลดิบ](evidence/d4/results/${r.id}.json) |`;
const yes = ok => (ok ? 'ผ่าน' : '**ไม่ผ่าน**');

const md = `# SiteGate · ผลทดสอบเว็บโหมดจำลอง (D4)

ผู้สอบ 40 · แทร็ก A ข้อ 7 · \`${TAG}\` · ชุดทดสอบของ B12 · รอบ 3 รันโดย B14 (yolo1 · Claude Code) · ${bangkok(started[0])} น. เวลาไทย

## 1. สรุป

**ผ่าน ${n.PASS}/${IDS.length} ข้อ · ไม่ผ่าน ${n.FAIL} · รันไม่ได้ ${n.BLOCKED}**${failed.length ? ` (${failed.map(r => r.id).join(', ')})` : ''} จุดตรวจตรง ${checks.filter(c => c.ok).length}/${checks.length} จุด ใช้เวลา ${(seconds / 60).toFixed(1)} นาที รันทั้งชุดครั้งเดียว ไม่มีการลองซ้ำอัตโนมัติ

{{SUMMARY}}

| เกณฑ์ของแผน (เว็บ mock รอบปกติ) | ผลจริง | ตัดสิน |
|---|---|---|
| PASS ${IDS.length}/${IDS.length}, FAIL 0, BLOCKED 0 | ${n.PASS} / ${n.FAIL} / ${n.BLOCKED} | ${yes(n.PASS === IDS.length)} |
| มีผลและ GIF ครบ ${IDS.length}/${IDS.length} | ผล ${IDS.length - n.BLOCKED} · GIF ${gifOk.length} | ${yes(gifOk.length === IDS.length && !n.BLOCKED)} |
| เปิดพร้อมภายใน 600 s | ฐานใหม่: \`up -d --build\` ${boot.compose_s.toFixed(1)} s แล้ว health พร้อมใน ${boot.health_after_s.toFixed(1)} s (เว็บ build จาก cache ดูส่วนที่ 3) | ${yes(boot.health_after_s <= 600)} |
| ชุดปกติ 30/30 จบภายใน 60 s | ${find('TC-LB-1', 'OK ครบ')?.actual}/30 ใน ${lbSeconds} s | ${yes(find('TC-LB-1', 'จบภายใน')?.ok && find('TC-LB-1', 'OK ครบ')?.ok)} |
| failover 20/20 | ${find('TC-FO-1', 'OK 20/20')?.actual}/20 | ${yes(find('TC-FO-1', 'OK 20/20')?.ok)} |

## 2. ข้อที่ไม่ผ่านและสาเหตุ

| รหัส | รอบ | จัดเป็น | สาเหตุและหลักฐาน | สิ่งที่ต้องทำ |
|---|---|---|---|---|
${[...failed.map(r => [r.id, 'รอบ 3 (รอบที่รายงาน)']), ...firstList.filter(f => f.result === 'FAIL' && !failed.some(r => r.id === f.id)).map(f => [f.id, 'รอบ 1 เท่านั้น'])]
  .map(([id, run]) => `| ${id} | ${run} | ${CAUSE[id].class} | ${CAUSE[id].cause} | ${CAUSE[id].todo} |`).join('\n')}

**ประวัติการรัน** รอบ 1 เวลา ${bangkok(firstList.map(r => r.started).sort()[0]).slice(11)} น. ได้ ${count(firstList, 'PASS')}/${IDS.length} เก็บผลเดิมไว้ที่ [evidence/d4-run1](evidence/d4-run1) โดยกลุ่ม 1 รันแยกก่อนกลุ่มอื่น รอบ 2 เวลา 21:15:45 น. ได้ 49/50 หลังแก้สคริปต์ ก่อนใช้ patch ([evidence/d4-run2](evidence/d4-run2) ลิงก์ GIF ในรายงานเก่าชี้ไปยัง GIF ของรอบ 3 แล้ว) รอบ 3 คือรอบนี้ รันทั้งชุดบนฐานข้อมูลเปล่าหลังใช้ patch และเพิ่ม \`.env.example\` ไม่ได้แก้สคริปต์หรือค่าคาดระหว่างรอบ 2 กับรอบ 3

{{LIMITS}}

## 4. ผลรายข้อ

ช่อง "ผลจริง" ยกจุดตรวจหลักมาแสดง จุดตรวจทั้งหมดอยู่ในผลดิบ ค่ารายงานใน TC-G8-2 ถึง TC-G10-1 เรียงเป็น รวม OK WARN ALERT INVALID ERROR อัตรา และสี (red หรือ none) เวลาเป็นเวลาไทยที่เริ่มข้อนั้นและระยะเวลาที่ใช้
${GROUPS.map(([title, re]) => `
### ${title}

| รหัส | อินพุต | ผลที่คาด | ผลจริง | จุดตรวจ | ผล | เวลา | หลักฐาน |
|---|---|---|---|---|---|---|---|
${runs.filter(r => re.test(r.id)).map(line).join('\n')}`).join('\n')}

## 5. ระบบที่ทดสอบและหลักฐาน

- **ระบบ:** Compose \`hw-40a-jfk4by\` ของ B06 (web, db, nginx, mock-ai-0, mock-ai-1) · AI_MODE, BUG_MODE, ENABLE_TEST_API, STUDENT_TAG = \`${build.env.join('`, `')}\` · Playwright ${json(path.join(HW, 'test/e2e/package.json')).dependencies['@playwright/test']} · Chromium headless 960×600
- **ล็อกการรัน:** [playwright.log](evidence/d4/playwright.log)
- **ป้ายบนหน้าเว็บ:** \`${runs.find(r => r.stamp)?.stamp}\`
- **SHA-256 ของโค้ดใน container:** ${Object.entries(build.sha256).map(([f, h]) => `\`${f.replace('/app/', '')}\` ${h.slice(0, 12)}`).join(' · ')}
- **GIF:** ${gifOk.length} ไฟล์ รวม ${(gifList.reduce((s, g) => s + g.bytes, 0) / 1e6).toFixed(1)} MB · ทุกไฟล์ 10 fps กว้าง 960 px · ยาวสุด ${Math.max(...gifList.map(g => g.seconds))} s · ใหญ่สุด ${(Math.max(...gifList.map(g => g.bytes)) / 1e6).toFixed(2)} MB (เพดาน 20 s และ 3 MB) ตรวจโดยถอดรหัสทุกไฟล์ด้วย Chromium ผลอยู่ใน [gif-check.json](evidence/d4/gif-check.json)
- **อ่าน GIF อย่างไร:** ฉากก่อนหน้าเป็นหน้าเว็บจริง ตัดช่วงรอออก ฉากสุดท้ายพื้นเข้มเป็นตารางที่สคริปต์สร้างจากผลตรวจ ไม่ใช่หน้าของเว็บ

**รันซ้ำ** ใน \`hw/test/e2e\` (ต้องมี Docker และ Node 22)

\`\`\`bash
npm ci && npx playwright install chromium
npx playwright test          # เปิด Compose เอง แล้วรัน ${IDS.length} ข้อ
node make-gif.mjs && node verify-gif.mjs && node make-report.mjs
\`\`\`

ชุดทดสอบล้างฐานจำลองก่อนทุกข้อ และ TC-FO-1 หยุด \`mock-ai-1\` ชั่วคราว ห้ามรันกับฐานจริงหรือโหมด gpu สำหรับ D5 ให้เปิดเว็บด้วย \`BUG_MODE=1\` แล้วตั้ง \`E2E_OUT\`, \`E2E_GIF_DIR\` และ \`E2E_RAW\` ไปที่อื่น เพื่อไม่ให้ทับหลักฐาน D4
`;
const parts = readFileSync(new URL('./report-notes.md', import.meta.url), 'utf8').split('<!-- split -->').map(s => s.trim());
writeFileSync(process.env.E2E_REPORT || path.join(HW, 'test/TEST-REPORT.md'), md.replace('{{SUMMARY}}', () => parts[0]).replace('{{LIMITS}}', () => parts[1]));
console.log(`${n.PASS} PASS, ${n.FAIL} FAIL, ${n.BLOCKED} BLOCKED; ${gifOk.length} GIF`);
