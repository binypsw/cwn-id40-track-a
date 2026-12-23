import { json } from '../../../lib/api.js';
import { query } from '../../../lib/db.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await query('SELECT 1');
    return json({ status: 'ok' });
  } catch {
    return json({ status: 'error' }, 503);
  }
}
