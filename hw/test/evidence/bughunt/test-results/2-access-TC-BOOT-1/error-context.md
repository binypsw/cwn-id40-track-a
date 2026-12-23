# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 2-access.spec.mjs >> TC-BOOT-1
- Location: lib/fixture.mjs:218:3

# Error details

```
Error: TC-BOOT-1: มี hw/app/.env.example (คำสั่ง cp ใช้ได้) expected true got false | /login: commit expected "ไม่มี git HEAD" got "unknown" | /submit: commit expected "ไม่มี git HEAD" got "unknown" | /results: commit expected "ไม่มี git HEAD" got "unknown" | /report: commit expected "ไม่มี git HEAD" got "unknown" | /telemetry: commit expected "ไม่มี git HEAD" got "unknown"
```

# Test source

```ts
  148 |     if (urgent) await page.getByTestId('submit-urgent').check();
  149 |     await sleep(300); // keep the chosen files visible in the GIF
  150 |     const [response] = await Promise.all([
  151 |       page.waitForResponse(r => r.url().endsWith('/api/batches') && r.request().method() === 'POST'),
  152 |       page.getByTestId('submit-send').click(),
  153 |     ]);
  154 |     const status = response.status();
  155 |     const message = page.getByTestId(status === 201 ? 'submit-ok' : 'submit-error');
  156 |     await message.waitFor();
  157 |     await sleep(400);
  158 |     const body = await response.json();
  159 |     return { status, body, code: body.error?.code, retry: response.headers()['retry-after'], text: await message.innerText() };
  160 |   }
  161 |   async rows(page) {
  162 |     return page.getByTestId('result-row').evaluateAll(list => list.map(r => ({
  163 |       ...r.dataset, cells: [...r.cells].map(c => c.innerText.trim()),
  164 |     })));
  165 |   }
  166 |   // Opens /results and waits until n rows are final.
  167 |   async results(user, n) {
  168 |     const page = await this.page(user, '/results');
  169 |     await page.waitForFunction(count => {
  170 |       const rows = [...document.querySelectorAll('[data-testid=result-row]')];
  171 |       return rows.length === count && rows.every(r => !['QUEUED', 'PROCESSING'].includes(r.dataset.status));
  172 |     }, n, { timeout: 90_000 });
  173 |     await sleep(500);
  174 |     return this.rows(page);
  175 |   }
  176 |   async report(date) {
  177 |     const page = await this.page('reviewer1', date ? `/report?date=${date}` : '/report');
  178 |     const rows = await page.getByTestId('report-row').evaluateAll(list => list.map(r => ({ ...r.dataset, red: r.classList.contains('red'), cells: [...r.cells].map(c => c.innerText.trim()) })));
  179 |     await sleep(500);
  180 |     return Object.fromEntries(rows.map(r => [r.unit, r]));
  181 |   }
  182 |   // Override through the dialog; returns the HTTP status and any message.
  183 |   async override(page, item, status, reason) {
  184 |     await page.locator(`[data-testid=result-row][data-item="${item}"]`).getByTestId('override-open').click();
  185 |     await page.getByTestId('override-status').selectOption(status);
  186 |     await page.getByTestId('override-reason').fill(reason);
  187 |     await sleep(150);
  188 |     const [response] = await Promise.all([
  189 |       page.waitForResponse(r => /\/override$/.test(r.url())),
  190 |       page.getByTestId('override-submit').click(),
  191 |     ]);
  192 |     const code = response.status();
  193 |     let error = null;
  194 |     if (code !== 200) {
  195 |       error = await page.getByTestId('override-error').innerText();
  196 |       await sleep(300);
  197 |       await page.getByRole('button', { name: 'ยกเลิก' }).click();
  198 |     } else await page.getByTestId('override-submit').waitFor({ state: 'detached' });
  199 |     return { code, error };
  200 |   }
  201 |   // Last GIF scene: the comparisons made by this script (not a page of the web).
  202 |   async summary() {
  203 |     const page = await (await this.context('summary')).newPage();
  204 |     const esc = v => String(typeof v === 'string' ? v : JSON.stringify(v)).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).slice(0, 90);
  205 |     const bad = this.checks.filter(c => !c.ok);
  206 |     const list = [...bad, ...this.checks.filter(c => c.ok)].slice(0, 14);
  207 |     await page.setContent(`<style>body{font:14px "Noto Sans Thai",sans-serif;margin:18px;background:#0f172a;color:#e2e8f0}
  208 |       h1{font-size:20px;margin:0 0 10px}td,th{padding:4px 8px;text-align:left;border-bottom:1px solid #334155}table{border-collapse:collapse;width:100%}
  209 |       .ok{color:#4ade80}.no{color:#f87171}</style><h1>ผลตรวจโดยสคริปต์ · ${this.id} · <span class="${bad.length ? 'no' : 'ok'}">${this.checks.length - bad.length}/${this.checks.length} จุดตรวจตรง</span></h1>
  210 |       <table><tr><th></th><th>จุดตรวจ</th><th>คาด</th><th>จริง</th></tr>${list.map(c => `<tr><td class="${c.ok ? 'ok' : 'no'}">${c.ok ? 'ตรง' : 'ไม่ตรง'}</td><td>${esc(c.name)}</td><td>${esc(c.expected)}</td><td>${esc(c.actual)}</td></tr>`).join('')}</table>
  211 |       ${this.checks.length > list.length ? `<p>และอีก ${this.checks.length - list.length} จุดในผลดิบ</p>` : ''}<p>${new Date().toISOString()} · hw-40a-jfk4by</p>`);
  212 |     this.cam.page = page;
  213 |     await this.cam.snap(2000);
  214 |   }
  215 | }
  216 | 
  217 | export function tc(id, { input, expected }, body) {
  218 |   base(id, async ({ browser, baseURL }) => {
  219 |     await makeImages(browser);
  220 |     const c = new Case(id, browser, baseURL);
  221 |     const started = new Date();
  222 |     let error = null;
  223 |     let stamp = null;
  224 |     try {
  225 |       await c.reset();
  226 |       await body(c);
  227 |     } catch (e) {
  228 |       error = e.message.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 800);
  229 |     }
  230 |     try {
  231 |       const health = await c.context('anonymous');
  232 |       const page = await health.newPage();
  233 |       await page.goto('/login');
  234 |       stamp = await page.getByTestId('build-stamp').innerText();
  235 |       await page.close();
  236 |     } catch { /* reported as null */ }
  237 |     const pass = !error && c.checks.length > 0 && c.checks.every(k => k.ok);
  238 |     await sleep(300);
  239 |     c.cam.on = false;
  240 |     await c.cam.loop;
  241 |     await c.summary().catch(() => {});
  242 |     await c.cam.stop();
  243 |     writeFileSync(path.join(OUT, 'results', `${id}.json`), JSON.stringify({
  244 |       id, result: pass ? 'PASS' : 'FAIL', started: started.toISOString(), seconds: (Date.now() - started) / 1000,
  245 |       stamp, input, expected, error, checks: c.checks,
  246 |     }, null, 1));
  247 |     for (const ctx of c.sessions.values()) await ctx.close();
> 248 |     if (!pass) throw new Error(error ?? `${id}: ${c.checks.filter(k => !k.ok).map(k => `${k.name} expected ${JSON.stringify(k.expected)} got ${JSON.stringify(k.actual)}`).join(' | ').slice(0, 1500)}`);
      |                      ^ Error: TC-BOOT-1: มี hw/app/.env.example (คำสั่ง cp ใช้ได้) expected true got false | /login: commit expected "ไม่มี git HEAD" got "unknown" | /submit: commit expected "ไม่มี git HEAD" got "unknown" | /results: commit expected "ไม่มี git HEAD" got "unknown" | /report: commit expected "ไม่มี git HEAD" got "unknown" | /telemetry: commit expected "ไม่มี git HEAD" got "unknown"
  249 |   });
  250 | }
  251 | export const pad = n => String(n).padStart(2, '0');
  252 | export const many = (n, stem, from = 1) => Array.from({ length: n }, (_, i) => `${stem}_${String(i + from).padStart(3, '0')}.jpg`);
  253 | export const OK = 'p5_nh0_nm0_nv0', WARN = 'p5_nh0_nm1_nv0', ALERT = 'p5_nh1_nm0_nv0', INVALID = 'p0_nh0_nm0_nv0', POISON = 'p5_nh0_nm0_nv0_poison';
  254 | 
```