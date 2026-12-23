import { timingSafeEqual } from 'node:crypto';
import { currentUser } from './auth.js';
import { canAccess } from './rules.js';

export class ApiError extends Error {
  constructor({ status, code, message, ...extra }) {
    super(message);
    this.status = status;
    this.body = { error: { code, message, ...extra } };
  }
}

export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

// action = G12 permission checked before the handler, or null for public routes.
export function route(action, handler) {
  return async (request, context) => {
    try {
      let user = null;
      if (action) {
        user = await currentUser();
        if (!user) throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบ' });
        if (!canAccess(user, action)) {
          throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้' });
        }
      }
      return await handler(request, { user, params: await context?.params });
    } catch (error) {
      if (error instanceof ApiError) {
        const retry = error.body.error.retry_after;
        return json(error.body, error.status, retry ? { 'Retry-After': String(retry) } : {});
      }
      console.error('[api]', request.method, new URL(request.url).pathname, error);
      return json({ error: { code: 'INTERNAL', message: 'ระบบขัดข้อง กรุณาลองใหม่' } }, 500);
    }
  };
}

export function requireTestKey(request) {
  // reset deletes everything: never expose it next to real data.
  if (process.env.ENABLE_TEST_API !== '1' || process.env.AI_MODE === 'gpu') {
    throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'ไม่พบ API นี้' });
  }
  const expected = Buffer.from(process.env.TEST_KEY ?? '');
  const given = Buffer.from(request.headers.get('x-test-key') ?? '');
  if (!expected.length || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new ApiError({ status: 403, code: 'BAD_TEST_KEY', message: 'X-Test-Key ไม่ถูกต้อง' });
  }
}

export async function readJson(request) {
  const body = await request.json().catch(() => null);
  if (body === null || typeof body !== 'object') {
    throw new ApiError({ status: 400, code: 'BAD_JSON', message: 'รูปแบบข้อมูลไม่ถูกต้อง' });
  }
  return body;
}
