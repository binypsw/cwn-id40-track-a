import { requirePage } from '../../lib/auth.js';
import { dailyReport, reportDate } from '../../lib/data.js';
import DatePicker from './DatePicker.js';

export default async function ReportPage({ searchParams }) {
  await requirePage('report', '/report');
  const { date: wanted } = await searchParams;
  const date = reportDate(typeof wanted === 'string' ? wanted : '') ?? reportDate('');
  const rows = await dailyReport(date);
  return (
    <section>
      <h1>รายงานรายวัน</h1>
      <div className="toolbar">
        <DatePicker date={date} />
        <a className="button" href={`/api/report/csv?date=${date}`} download data-testid="report-export-csv">ดาวน์โหลด CSV</a>
      </div>
      <table>
        <thead><tr><th>ไซต์</th><th>ทั้งหมด</th><th>OK</th><th>WARN</th><th>ALERT</th><th>INVALID</th><th>ERROR</th><th>อัตราปกติ (%)</th></tr></thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.unit} className={row.alert_flag === 'red' ? 'red' : undefined} data-testid="report-row" data-unit={row.unit}
              data-ok-rate={row.ok_rate} data-alert={row.alert_flag} data-total={row.total} data-n-ok={row.ok} data-n-warn={row.warn}
              data-n-alert={row.alert} data-n-invalid={row.invalid} data-n-error={row.error}>
              <td>{row.unit}</td><td>{row.total}</td><td>{row.ok}</td><td>{row.warn}</td><td>{row.alert}</td>
              <td>{row.invalid}</td><td>{row.error}</td><td>{row.ok_rate}{row.alert_flag === 'red' && ' · ต่ำกว่าเกณฑ์ 90.0'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
