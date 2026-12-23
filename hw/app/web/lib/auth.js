import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { query } from './db.js';
import { canAccess } from './rules.js';

export const COOKIE = 'sg_session';
const SESSION_HOURS = 12;
export const HOME = { staff: '/submit', reviewer: '/results', admin: '/telemetry' };
const sha256 = text => createHash('sha256').update(text).digest('hex');
// Compared when the username is unknown, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 10);

export async function login(username, password) {
  const { rows: [user] } = await query('SELECT id, role, unit, password_hash FROM users WHERE username = $1', [username]);
  const valid = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !valid) return null;
  const token = randomBytes(32).toString('hex');
  await query(`INSERT INTO sessions (token_sha256, user_id, expires_at)
    VALUES ($1, $2, now() + make_interval(hours => $3))`, [sha256(token), user.id, SESSION_HOURS]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: SESSION_HOURS * 3600,
  });
  return { role: user.role, unit: user.unit, home: HOME[user.role] };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query('DELETE FROM sessions WHERE token_sha256 = $1', [sha256(token)]);
  jar.delete(COOKIE);
}

export async function currentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { rows: [user] } = await query(`SELECT u.id, u.username, u.role, u.unit
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_sha256 = $1 AND s.expires_at > now()`, [sha256(token)]);
  return user ?? null;
}

// G12 for pages: back to /login, which never redirects onwards (V14).
export async function requirePage(action, path) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!canAccess(user, action)) redirect(`/login?denied=${encodeURIComponent(path)}`);
  return user;
}
