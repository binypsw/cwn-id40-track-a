// Opens the B06 compose stack and measures the time to a healthy web.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { APP, OUT, RAW, compose, until } from './lib/env.mjs';

export default async function setup() {
  mkdirSync(path.join(OUT, 'results'), { recursive: true });
  mkdirSync(RAW, { recursive: true });
  const base = process.env.E2E_BASE_URL || 'http://127.0.0.1:3430';
  const env_example = existsSync(path.join(APP, '.env.example'));
  const t0 = Date.now();
  if (process.env.E2E_SKIP_UP !== '1') await compose('up', '-d', '--build');
  const t1 = Date.now();
  await until('health 200', () => fetch(`${base}/api/health`).then(r => r.ok, () => false), 600_000, 250);
  const boot = { env_example, compose_s: (t1 - t0) / 1000, health_after_s: (Date.now() - t1) / 1000 };
  writeFileSync(path.join(OUT, 'boot.json'), JSON.stringify(boot, null, 2));
}
