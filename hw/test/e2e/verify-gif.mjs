// Independent check of the GIF files: Chromium decodes each one and the last scene must match its PNG.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import config from './playwright.config.mjs';
import { GIFS, OUT, RAW } from './lib/env.mjs';

const browser = await chromium.launch(config.use.launchOptions);
const page = await browser.newPage();
await page.route('http://127.0.0.1/**', r => (r.request().url().endsWith('/') ? r.fulfill({ contentType: 'text/html', body: '<p>' }) : r.abort()));
await page.goto('http://127.0.0.1/');
const results = [];
for (const file of readdirSync(GIFS).filter(f => /^TC-.*\.gif$/.test(f)).sort()) {
  const id = file.slice(0, -4);
  const dir = path.join(RAW, id);
  const { frames } = JSON.parse(readFileSync(path.join(dir, 'frames.json'), 'utf8'));
  const full = path.join(GIFS, file);
  const info = await page.evaluate(async ([gif, png]) => {
    const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const dec = new ImageDecoder({ data: bytes(gif), type: 'image/gif' });
    await dec.tracks.ready;
    await dec.completed;
    const n = dec.tracks.selectedTrack.frameCount;
    const delays = new Set();
    let last;
    for (let i = 0; i < n; i++) { last?.close(); last = (await dec.decode({ frameIndex: i })).image; delays.add(last.duration / 1000); }
    const width = last.displayWidth, height = last.displayHeight;
    const pixels = img => { const c = new OffscreenCanvas(width, height); const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, width, height).data; };
    const a = pixels(last), b = pixels(await createImageBitmap(new Blob([bytes(png)])));
    let far = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) far++;
    return { n, width, height, delays: [...delays], far_px: far };
  }, [readFileSync(full, 'base64'), readFileSync(path.join(dir, frames.at(-1).file), 'base64')]);
  const bytes = statSync(full).size;
  const ok = info.width === 960 && info.delays.join() === '100' && info.n <= 200 && bytes <= 3 * 1024 * 1024 && info.far_px < info.width * info.height * 0.001;
  results.push({ id, ok, bytes, seconds: info.n / 10, ...info });
}
await browser.close();
writeFileSync(path.join(OUT, 'gif-check.json'), JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok);
console.log(`${results.length - bad.length}/${results.length} GIF ok`, bad);
process.exit(bad.length ? 1 : 0);
