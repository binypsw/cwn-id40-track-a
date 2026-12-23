import { ApiError, json, readJson, requireTestKey, route } from '../../../../lib/api.js';
import { query } from '../../../../lib/db.js';

export const POST = route(null, async request => {
  requireTestKey(request);
  const { paused } = await readJson(request);
  if (typeof paused !== 'boolean') {
    throw new ApiError({ status: 400, code: 'BAD_PAUSED', message: 'paused ต้องเป็น true หรือ false' });
  }
  await query('UPDATE dispatcher_state SET paused = $1, updated_at = now() WHERE id = 1', [paused]);
  return json({ paused });
});
