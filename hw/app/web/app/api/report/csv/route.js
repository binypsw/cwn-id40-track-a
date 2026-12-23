import { ApiError, route } from '../../../../lib/api.js';
import { dailyReport, reportDate } from '../../../../lib/data.js';
import { reportCsv } from '../../../../lib/rules.js';

export const GET = route('report', async request => {
  const date = reportDate(new URL(request.url).searchParams.get('date'));
  if (!date) throw new ApiError({ status: 400, code: 'BAD_DATE', message: 'วันที่ไม่ถูกต้อง' });
  return new Response(reportCsv(date, await dailyReport(date)), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="sitegate-report-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
