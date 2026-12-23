import { json, requireTestKey, route } from '../../../../lib/api.js';
import { tx } from '../../../../lib/db.js';

export const POST = route(null, async request => {
  requireTestKey(request);
  await tx(async db => {
    await db.query('SELECT pg_advisory_xact_lock(6006)');
    await db.query('SELECT 1 FROM dispatcher_state WHERE id = 1 FOR UPDATE');
    await db.query('DELETE FROM batches'); // cascades to items, blobs, attempts, overrides
    await db.query('DELETE FROM upstream_stats');
    await db.query('UPDATE dispatcher_state SET paused = false, last_seq = 0, urgent_streak = 0, updated_at = now() WHERE id = 1');
  });
  return json({ ok: true });
});
