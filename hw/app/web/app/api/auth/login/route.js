import { ApiError, json, readJson, route } from '../../../../lib/api.js';
import { login } from '../../../../lib/auth.js';

export const POST = route(null, async request => {
  const { username, password } = await readJson(request);
  const session = typeof username === 'string' && typeof password === 'string'
    ? await login(username.trim(), password) : null;
  if (!session) throw new ApiError({ status: 401, code: 'LOGIN_FAILED', message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  return json(session);
});
