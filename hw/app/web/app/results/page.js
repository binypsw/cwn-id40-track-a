import { requirePage } from '../../lib/auth.js';
import { listItems } from '../../lib/data.js';
import { canAccess } from '../../lib/rules.js';
import ResultsTable from './ResultsTable.js';

export default async function ResultsPage() {
  const user = await requirePage('results', '/results');
  // JSON round trip: the first render gets the same shapes as GET /api/items.
  const items = JSON.parse(JSON.stringify(await listItems(user)));
  return (
    <section>
      <h1>ผลตรวจ · {user.unit ? `ไซต์ ${user.unit}` : 'ทุกไซต์'}</h1>
      <ResultsTable initial={{ items }} canOverride={canAccess(user, 'override')} />
    </section>
  );
}
