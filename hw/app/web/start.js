// Container entry point: migrate, seed, then supervise next + dispatcher.
import { spawn } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const USERS = [
  ['staff1', 'staff', 'U1'],
  ['staff2', 'staff', 'U2'],
  ['reviewer1', 'reviewer', null],
  ['admin1', 'admin', null],
];

async function prepareDatabase() {
  const password = process.env.SEED_PASSWORD
    || (process.env.AI_MODE === 'gpu' ? '' : 'Hw-test-pass');
  if (!password) throw new Error('AI_MODE=gpu requires SEED_PASSWORD in .env');

  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(6001)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const dir = new URL('./db/migrations/', import.meta.url);
    for (const name of (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()) {
      const done = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [name]);
      if (done.rowCount) continue;
      await client.query(await readFile(new URL(name, dir), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      console.log(`[start] applied ${name}`);
    }
    for (const [username, role, unit] of USERS) {
      const { rows: [user] } = await client.query('SELECT id, password_hash FROM users WHERE username = $1', [username]);
      if (user && await bcrypt.compare(password, user.password_hash)) continue;
      const hash = await bcrypt.hash(password, 10);
      if (user) {
        // The configured password changed (e.g. mock -> gpu): the public test
        // password and its sessions must stop working.
        await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [user.id, hash]);
        await client.query('DELETE FROM sessions WHERE user_id = $1', [user.id]);
      } else {
        await client.query('INSERT INTO users (username, password_hash, role, unit) VALUES ($1,$2,$3,$4)', [username, hash, role, unit]);
      }
    }
    await client.query('DELETE FROM sessions WHERE expires_at < now()');
    await client.query('COMMIT');
  } finally {
    await client.end();
  }
}

await prepareDatabase();

const children = [
  ['web', ['node_modules/next/dist/bin/next', 'start', '-H', process.env.HOSTNAME || '0.0.0.0', '-p', process.env.PORT || '3430']],
  ['dispatcher', ['dispatcher/index.js']],
].map(([name, args]) => {
  const child = spawn(process.execPath, args, { stdio: 'inherit' });
  child.on('exit', (code, signal) => {
    if (!stopping) console.error(`[start] ${name} exited (${signal ?? code}), stopping container`);
    stop(stopping ? 0 : 1);
  });
  return child;
});

let stopping = false;
let running = children.length;
function stop(code) {
  if (!stopping) {
    stopping = true;
    process.exitCode = code;
    for (const child of children) child.kill('SIGTERM');
    setTimeout(() => process.exit(), 8000).unref();
  }
}
for (const child of children) child.on('exit', () => { if (--running === 0) process.exit(); });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => stop(0));
