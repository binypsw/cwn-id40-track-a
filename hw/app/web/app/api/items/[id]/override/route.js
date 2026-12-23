import { ApiError, json, readJson, route } from '../../../../../lib/api.js';
import { getItem } from '../../../../../lib/data.js';
import { tx } from '../../../../../lib/db.js';
import { planOverride } from '../../../../../lib/rules.js';

export const POST = route('override', async (request, { user, params }) => {
  const { status, reason } = await readJson(request);
  const notFound = new ApiError({ status: 404, code: 'NOT_FOUND', message: 'ไม่พบรายการนี้' });
  if (!/^\d{1,15}$/.test(params.id)) throw notFound;
  await tx(async db => {
    const { rows: [item] } = await db.query('SELECT id, unit, status, original_status FROM items WHERE id = $1 FOR UPDATE', [params.id]);
    if (!item) throw notFound;
    const plan = planOverride(user, item, status, reason);
    if (plan.error) throw new ApiError(plan.error);
    const { audit } = plan;
    await db.query('INSERT INTO overrides (item_id, old_status, new_status, reason, user_id) VALUES ($1, $2, $3, $4, $5)',
      [audit.item_id, audit.old_status, audit.new_status, audit.reason, audit.user_id]);
    await db.query('UPDATE items SET status = $2 WHERE id = $1', [item.id, plan.item.status]);
  });
  return json(await getItem(params.id));
});
