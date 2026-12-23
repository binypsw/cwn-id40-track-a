// raw/<TC>/*.png -> evidence/gif/<TC>.gif : 10 fps, 960 px, at most 20 s and 3 MB.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import gifenc from 'gifenc';
import { PNG } from 'pngjs';
import { GIFS, OUT, RAW } from './lib/env.mjs';

const { GIFEncoder, quantize, applyPalette } = gifenc;
const TICK = 100, MAX_TICKS = 200, MAX_BYTES = 3 * 1024 * 1024;
const WAIT = 12; // a scene that did not change is shown for at most 1.2 s
const SUMMARY = 25;

// Number of 100 ms ticks of each scene. Waiting time is cut; full times stay in frames.json.
function plan({ frames, end }) {
  const ticks = frames.map((f, i) => {
    if (i === frames.length - 1) return SUMMARY;
    const ms = (frames[i + 1]?.t ?? end) - f.t;
    return Math.min(WAIT, Math.max(3, Math.round(ms / TICK)));
  });
  for (let sum = ticks.reduce((a, b) => a + b, 0); sum > MAX_TICKS; sum--) {
    const longest = ticks.slice(0, -1).reduce((best, n, i, all) => (n > all[best] ? i : best), 0);
    ticks[longest]--;
  }
  return ticks;
}

function encode(dir, frames, ticks) {
  const gif = GIFEncoder();
  let before = null;
  frames.forEach((f, i) => {
    const { data, width, height } = PNG.sync.read(readFileSync(path.join(dir, f.file)));
    if (width !== 960) throw new Error(`${dir}/${f.file}: width ${width}`);
    const palette = quantize(data, 255);
    const index = applyPalette(data, palette);
    palette.push([0, 0, 0]); // last entry: "same as the previous frame"
    const clear = palette.length - 1;
    if (before) {
      const a = new Uint32Array(data.buffer, data.byteOffset, width * height);
      const b = new Uint32Array(before.buffer, before.byteOffset, width * height);
      for (let p = 0; p < index.length; p++) if (a[p] === b[p]) index[p] = clear;
    }
    const options = { palette, delay: TICK, transparent: true, transparentIndex: clear, dispose: 1 };
    gif.writeFrame(index, width, height, options);
    const same = new Uint8Array(index.length).fill(clear);
    for (let n = 1; n < ticks[i]; n++) gif.writeFrame(same, width, height, options);
    before = data;
  });
  gif.finish();
  return Buffer.from(gif.bytes());
}

mkdirSync(GIFS, { recursive: true });
const list = [];
for (const id of readdirSync(RAW).filter(d => d.startsWith('TC-')).sort()) {
  const dir = path.join(RAW, id);
  const raw = JSON.parse(readFileSync(path.join(dir, 'frames.json'), 'utf8'));
  const ticks = plan(raw);
  const bytes = encode(dir, raw.frames, ticks);
  const seconds = ticks.reduce((a, b) => a + b, 0) / 10;
  if (bytes.length > MAX_BYTES || seconds > 20) throw new Error(`${id}: ${bytes.length} bytes, ${seconds} s`);
  writeFileSync(path.join(GIFS, `${id}.gif`), bytes);
  list.push({ id, scenes: raw.frames.length, seconds, recorded_s: (raw.end - raw.frames[0].t) / 1000, bytes: bytes.length });
}
writeFileSync(path.join(OUT, 'gif.json'), JSON.stringify(list, null, 1));
console.log(`${list.length} GIF, ${(list.reduce((s, g) => s + g.bytes, 0) / 1e6).toFixed(1)} MB, longest ${Math.max(...list.map(g => g.seconds))} s, largest ${Math.max(...list.map(g => g.bytes))} bytes`);
