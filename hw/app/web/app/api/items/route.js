import { json, route } from '../../../lib/api.js';
import { listItems } from '../../../lib/data.js';

export const GET = route('results', async (_request, { user }) => json({ items: await listItems(user) }));
