import { ApiError, json, route } from '../../../lib/api.js';
import { dailyReport, reportDate } from '../../../lib/data.js';

export const GET = route('report', async request => {
  const date = reportDate(new URL(request.url).searchParams.get('date'));
  if (!date) throw new ApiError({ status: 400, code: 'BAD_DATE', message: 'วันที่ไม่ถูกต้อง' });
  return json({ date, rows: await dailyReport(date) });
});
