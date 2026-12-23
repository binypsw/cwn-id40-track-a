import { json, route } from '../../../lib/api.js';
import { telemetry } from '../../../lib/data.js';

export const GET = route('telemetry', async () => json(await telemetry()));
