import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url));
export const E2E = path.resolve(here, '..');
export const HW = path.resolve(E2E, '../..');
export const APP = path.join(HW, 'app');
export const TAG = 'hw-40a-jfk4by';
export const LOG = path.join(APP, 'logs/nginx_access.log');
// Override both for another run (e.g. the bug hunt) to keep D4 evidence intact.
export const OUT = path.resolve(process.env.E2E_OUT || path.join(HW, 'test/evidence/d4'));
export const GIFS = path.resolve(process.env.E2E_GIF_DIR || path.join(HW, 'evidence/gif'));
export const RAW = path.resolve(process.env.E2E_RAW || path.join(E2E, 'raw'));
// Published mock-only values from the assignment, not real credentials.
export const PASSWORD = process.env.E2E_PASSWORD || 'Hw-test-pass';
export const TEST_KEY = process.env.E2E_TEST_KEY || 'hw-test-key';

const run = promisify(execFile);
export async function compose(...args) {
  const { stdout } = await run('docker', ['compose', ...args], { cwd: APP, maxBuffer: 64e6 });
  return stdout;
}

// Rows of a SELECT, or [] for other statements (mock database only).
export async function sql(text) {
  const select = /^\s*select/i.test(text);
  const wrapped = select ? `SELECT coalesce(json_agg(e2e_row), '[]') FROM (${text}) e2e_row` : text;
  const out = await compose('exec', '-T', 'db', 'psql', '-U', 'sitegate', '-d', 'sitegate', '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', wrapped);
  return select ? JSON.parse(out) : [];
}

export const logLines = () => readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map(line => {
  const [id, msec, upstream, , , status, method, uri, tag] = line.split('|');
  return { id, msec: Number(msec), upstream, status: Number(status), method, uri, tag };
});
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function until(what, probe, ms = 60_000, every = 200) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await probe();
    if (value) return value;
    if (Date.now() > end) throw new Error(`timeout: ${what}`);
    await sleep(every);
  }
}
