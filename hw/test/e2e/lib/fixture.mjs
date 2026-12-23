import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test as base } from '@playwright/test';
import { OUT, PASSWORD, RAW, TEST_KEY, sleep, until } from './env.mjs';

// ---- images -------------------------------------------------------------
let images;
async function makeImages(browser) {
  if (images) return images;
  const page = await browser.newPage();
  const [jpg, png] = await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 48 });
    const g = c.getContext('2d');
    g.fillStyle = '#f59e0b'; g.fillRect(0, 0, 64, 48);
    g.fillStyle = '#1e3a8a'; g.fillRect(20, 10, 24, 34);
    return ['image/jpeg', 'image/png'].map(t => c.toDataURL(t).split(',')[1]);
  });
  await page.close();
  images = { jpg: Buffer.from(jpg, 'base64'), png: Buffer.from(png, 'base64') };
  return images;
}
const MIME = { png: 'image/png', gif: 'image/gif' };

// ---- screen recorder: distinct 960 px frames with their time --------------
class Recorder {
  constructor(id) {
    this.dir = path.join(RAW, id);
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.frames = []; this.page = null; this.on = false; this.last = '';
  }
  async snap(hold = 0) {
    if (!this.page || this.page.isClosed()) return;
    const png = await this.page.screenshot({ caret: 'initial', timeout: 5000 }).catch(() => null);
    if (!png) return;
    const hash = createHash('md5').update(png).digest('hex');
    if (hash === this.last && !hold) return;
    this.last = hash;
    const file = `${String(this.frames.length).padStart(4, '0')}.png`;
    writeFileSync(path.join(this.dir, file), png);
    this.frames.push({ t: Date.now(), file, hold });
  }
  async show(page) { this.page = page; if (!this.on) { this.on = true; this.loop = this.spin(); } }
  async spin() { while (this.on) { await this.snap(); await sleep(100); } }
  async stop() {
    this.on = false;
    await this.loop;
    writeFileSync(path.join(this.dir, 'frames.json'), JSON.stringify({ end: Date.now(), frames: this.frames }));
  }
}

// ---- one test case --------------------------------------------------------
export class Case {
  constructor(id, browser, baseURL) {
    Object.assign(this, { id, browser, baseURL, checks: [], sessions: new Map(), cam: new Recorder(id) });
  }
  // Records every comparison; the case fails at the end if any of them differs.
  check(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    this.checks.push({ name, expected, actual, ok });
    return ok;
  }
  file(name, bytes) {
    const ext = name.split('.').pop().toLowerCase();
    let buffer = ext === 'png' ? images.png : images.jpg;
    if (ext === 'gif') buffer = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    if (bytes !== undefined) buffer = Buffer.concat([buffer, Buffer.alloc(Math.max(0, bytes - buffer.length))]).subarray(0, bytes);
    return { name, mimeType: MIME[ext] ?? 'image/jpeg', buffer };
  }
  async context(key) {
    if (!this.sessions.has(key)) {
      const ctx = await this.browser.newContext({ baseURL: this.baseURL, viewport: { width: 960, height: 600 }, acceptDownloads: true });
      this.sessions.set(key, ctx);
    }
    return this.sessions.get(key);
  }
  // Session of one account, signed in through the login API.
  async as(user) {
    const fresh = !this.sessions.has(user);
    const ctx = await this.context(user);
    if (fresh) {
      const r = await ctx.request.post('/api/auth/login', { data: { username: user, password: PASSWORD } });
      if (r.status() !== 200) throw new Error(`login ${user}: ${r.status()}`);
    }
    return ctx;
  }
  async page(user, url) {
    const ctx = await this.as(user);
    const page = ctx.pages()[0] ?? await ctx.newPage();
    if (url) await page.goto(url);
    await this.cam.show(page);
    return page;
  }
  async api(user, method, url, options = {}) {
    const ctx = user ? await this.as(user) : await this.context('anonymous');
    const r = await ctx.request.fetch(url, { method, maxRedirects: 0, ...options });
    const text = await r.text();
    let body = text;
    try { body = JSON.parse(text); } catch { /* CSV or HTML */ }
    return { status: r.status(), headers: r.headers(), body };
  }
  testApi(url, data, key = TEST_KEY) {
    return this.api(null, 'POST', url, { data, headers: key ? { 'X-Test-Key': key } : {} });
  }
  async reset() {
    // Requests already sent must finish first, so their results are not lost.
    await this.testApi('/api/test/dispatcher', { paused: true });
    await until('no PROCESSING row', async () =>
      (await this.items()).every(i => i.status !== 'PROCESSING'), 90_000);
    const r = await this.testApi('/api/test/reset', {});
    if (r.status !== 200) throw new Error(`reset: ${r.status}`);
  }
  async pause(paused) {
    const r = await this.testApi('/api/test/dispatcher', { paused });
    if (r.status !== 200 || r.body.paused !== paused) throw new Error(`dispatcher paused=${paused}: ${r.status}`);
  }
  async items(user = 'reviewer1') { return (await this.api(user, 'GET', '/api/items')).body.items; }
  async done(ms = 90_000) {
    return until('final status', async () => {
      const items = await this.items();
      return items.length && items.every(i => !['QUEUED', 'PROCESSING'].includes(i.status)) ? items : null;
    }, ms);
  }
  async pending() { return (await this.api('admin1', 'GET', '/api/telemetry')).body.pending_normal; }
  // Setup data only: same API and session as the page.
  async send(user, names, { urgent = false } = {}) {
    const form = new FormData();
    for (const name of names) {
      const f = typeof name === 'string' ? this.file(name) : name;
      form.append('files', new File([f.buffer], f.name, { type: f.mimeType }));
    }
    form.append('urgent', String(urgent));
    return this.api(user, 'POST', '/api/batches', { multipart: form });
  }
  // Many images in batches of 30, keeping the queue below the G6 limit.
  async fill(user, names) {
    for (let i = 0; i < names.length; i += 30) {
      await until('queue room', async () => await this.pending() <= 150);
      const r = await this.send(user, names.slice(i, i + 30));
      if (r.status !== 201) throw new Error(`fill: ${r.status} ${JSON.stringify(r.body)}`);
    }
  }
  // The main action: choose files and press send on /submit.
  async submit(user, files, { urgent = false } = {}) {
    const page = await this.page(user, '/submit');
    await page.getByTestId('submit-files').setInputFiles(files.map(f => (typeof f === 'string' ? this.file(f) : f)));
    if (urgent) await page.getByTestId('submit-urgent').check();
    await sleep(300); // keep the chosen files visible in the GIF
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/batches') && r.request().method() === 'POST'),
      page.getByTestId('submit-send').click(),
    ]);
    const status = response.status();
    const message = page.getByTestId(status === 201 ? 'submit-ok' : 'submit-error');
    await message.waitFor();
    await sleep(400);
    const body = await response.json();
    return { status, body, code: body.error?.code, retry: response.headers()['retry-after'], text: await message.innerText() };
  }
  async rows(page) {
    return page.getByTestId('result-row').evaluateAll(list => list.map(r => ({
      ...r.dataset, cells: [...r.cells].map(c => c.innerText.trim()),
    })));
  }
  // Opens /results and waits until n rows are final.
  async results(user, n) {
    const page = await this.page(user, '/results');
    await page.waitForFunction(count => {
      const rows = [...document.querySelectorAll('[data-testid=result-row]')];
      return rows.length === count && rows.every(r => !['QUEUED', 'PROCESSING'].includes(r.dataset.status));
    }, n, { timeout: 90_000 });
    await sleep(500);
    return this.rows(page);
  }
  async report(date) {
    const page = await this.page('reviewer1', date ? `/report?date=${date}` : '/report');
    const rows = await page.getByTestId('report-row').evaluateAll(list => list.map(r => ({ ...r.dataset, red: r.classList.contains('red'), cells: [...r.cells].map(c => c.innerText.trim()) })));
    await sleep(500);
    return Object.fromEntries(rows.map(r => [r.unit, r]));
  }
  // Override through the dialog; returns the HTTP status and any message.
  async override(page, item, status, reason) {
    await page.locator(`[data-testid=result-row][data-item="${item}"]`).getByTestId('override-open').click();
    await page.getByTestId('override-status').selectOption(status);
    await page.getByTestId('override-reason').fill(reason);
    await sleep(150);
    const [response] = await Promise.all([
      page.waitForResponse(r => /\/override$/.test(r.url())),
      page.getByTestId('override-submit').click(),
    ]);
    const code = response.status();
    let error = null;
    if (code !== 200) {
      error = await page.getByTestId('override-error').innerText();
      await sleep(300);
      await page.getByRole('button', { name: 'ยกเลิก' }).click();
    } else await page.getByTestId('override-submit').waitFor({ state: 'detached' });
    return { code, error };
  }
  // Last GIF scene: the comparisons made by this script (not a page of the web).
  async summary() {
    const page = await (await this.context('summary')).newPage();
    const esc = v => String(typeof v === 'string' ? v : JSON.stringify(v)).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).slice(0, 90);
    const bad = this.checks.filter(c => !c.ok);
    const list = [...bad, ...this.checks.filter(c => c.ok)].slice(0, 14);
    await page.setContent(`<style>body{font:14px "Noto Sans Thai",sans-serif;margin:18px;background:#0f172a;color:#e2e8f0}
      h1{font-size:20px;margin:0 0 10px}td,th{padding:4px 8px;text-align:left;border-bottom:1px solid #334155}table{border-collapse:collapse;width:100%}
      .ok{color:#4ade80}.no{color:#f87171}</style><h1>ผลตรวจโดยสคริปต์ · ${this.id} · <span class="${bad.length ? 'no' : 'ok'}">${this.checks.length - bad.length}/${this.checks.length} จุดตรวจตรง</span></h1>
      <table><tr><th></th><th>จุดตรวจ</th><th>คาด</th><th>จริง</th></tr>${list.map(c => `<tr><td class="${c.ok ? 'ok' : 'no'}">${c.ok ? 'ตรง' : 'ไม่ตรง'}</td><td>${esc(c.name)}</td><td>${esc(c.expected)}</td><td>${esc(c.actual)}</td></tr>`).join('')}</table>
      ${this.checks.length > list.length ? `<p>และอีก ${this.checks.length - list.length} จุดในผลดิบ</p>` : ''}<p>${new Date().toISOString()} · hw-40a-jfk4by</p>`);
    this.cam.page = page;
    await this.cam.snap(2000);
  }
}

export function tc(id, { input, expected }, body) {
  base(id, async ({ browser, baseURL }) => {
    await makeImages(browser);
    const c = new Case(id, browser, baseURL);
    const started = new Date();
    let error = null;
    let stamp = null;
    try {
      await c.reset();
      await body(c);
    } catch (e) {
      error = e.message.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 800);
    }
    try {
      const health = await c.context('anonymous');
      const page = await health.newPage();
      await page.goto('/login');
      stamp = await page.getByTestId('build-stamp').innerText();
      await page.close();
    } catch { /* reported as null */ }
    const pass = !error && c.checks.length > 0 && c.checks.every(k => k.ok);
    await sleep(300);
    c.cam.on = false;
    await c.cam.loop;
    await c.summary().catch(() => {});
    await c.cam.stop();
    writeFileSync(path.join(OUT, 'results', `${id}.json`), JSON.stringify({
      id, result: pass ? 'PASS' : 'FAIL', started: started.toISOString(), seconds: (Date.now() - started) / 1000,
      stamp, input, expected, error, checks: c.checks,
    }, null, 1));
    for (const ctx of c.sessions.values()) await ctx.close();
    if (!pass) throw new Error(error ?? `${id}: ${c.checks.filter(k => !k.ok).map(k => `${k.name} expected ${JSON.stringify(k.expected)} got ${JSON.stringify(k.actual)}`).join(' | ').slice(0, 1500)}`);
  });
}
export const pad = n => String(n).padStart(2, '0');
export const many = (n, stem, from = 1) => Array.from({ length: n }, (_, i) => `${stem}_${String(i + from).padStart(3, '0')}.jpg`);
export const OK = 'p5_nh0_nm0_nv0', WARN = 'p5_nh0_nm1_nv0', ALERT = 'p5_nh1_nm0_nv0', INVALID = 'p0_nh0_nm0_nv0', POISON = 'p5_nh0_nm0_nv0_poison';
