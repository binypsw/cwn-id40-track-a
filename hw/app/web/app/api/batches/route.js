import { ApiError, json, route } from '../../../lib/api.js';
import { PENDING_NORMAL_SQL, tx } from '../../../lib/db.js';
import { checkQueue, isUrgent, validateBatch } from '../../../lib/rules.js';

// Order: G12 (route) -> G1 -> G2 -> G3 -> G6. One transaction per batch.
export const POST = route('submit', async (request, { user }) => {
  const form = await request.formData().catch(() => {
    throw new ApiError({ status: 400, code: 'BAD_FORM', message: 'อ่านข้อมูลที่ส่งมาไม่ได้' });
  });
  // Browsers send one nameless empty part when no file is selected.
  const files = form.getAll('files').filter(f => typeof f === 'string' || f.name !== '' || f.size > 0);
  const urgent = isUrgent(form.get('urgent'));
  const invalid = validateBatch(files, urgent);
  if (invalid) throw new ApiError(invalid);

  const result = await tx(async db => {
    if (!urgent) {
      await db.query('SELECT pg_advisory_xact_lock(6006)'); // G6: serialize normal batches of both sites
      const { rows: [{ pending }] } = await db.query(PENDING_NORMAL_SQL);
      const full = checkQueue(pending, files.length);
      if (full) throw new ApiError(full);
    }
    const { rows: [batch] } = await db.query(`INSERT INTO batches (user_id, unit, urgent, n_items)
      VALUES ($1, $2, $3, $4) RETURNING id::int, received_at`, [user.id, user.unit, urgent, files.length]);
    const items = [];
    for (const file of files) {
      const filename = file.name.split(/[\\/]/).pop();
      const { rows: [{ id }] } = await db.query(`INSERT INTO items (batch_id, unit, filename, size_bytes, urgent, received_at)
        SELECT id, unit, $2, $3, urgent, received_at FROM batches WHERE id = $1 RETURNING id::int`, [batch.id, filename, file.size]);
      await db.query('INSERT INTO item_blobs (item_id, data, mime) VALUES ($1, $2, $3)',
        [id, Buffer.from(await file.arrayBuffer()), /\.png$/i.test(filename) ? 'image/png' : 'image/jpeg']);
      items.push({ id, filename });
    }
    return { batch_id: batch.id, n: items.length, urgent, items };
  });
  return json(result, 201);
});
