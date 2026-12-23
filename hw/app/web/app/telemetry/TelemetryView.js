'use client';
import { formatTime, usePolling } from '../client.js';

export default function TelemetryView({ initial }) {
  const { data, failed } = usePolling('/api/telemetry', initial, 2000);
  return (
    <>
      {failed && <p className="error">อัปเดตไม่สำเร็จ กำลังลองใหม่</p>}
      <dl>
        <dt>รูปปกติที่ค้าง</dt><dd data-testid="telemetry-pending">{data.pending_normal}</dd>
        <dt>รูปด่วนที่ค้าง</dt><dd data-testid="telemetry-pending-urgent">{data.pending_urgent}</dd>
        <dt>Dispatcher</dt><dd data-testid="telemetry-dispatcher">{data.paused ? 'หยุด' : 'ทำงาน'}</dd>
        <dt>ลำดับหยิบล่าสุด</dt><dd data-testid="telemetry-last-seq">{data.last_seq}</dd>
      </dl>
      <table>
        <thead><tr><th>upstream</th><th>สถานะ</th><th>จำนวนคำตอบ</th><th>ตอบล่าสุด (ไทย)</th><th>ล้มเหลวล่าสุด (ไทย)</th></tr></thead>
        <tbody>
          {data.upstreams.map(u => (
            <tr key={u.addr} data-testid="upstream-row" data-upstream={u.addr} data-state={u.state} data-count={u.count}>
              <td>{u.addr}</td><td><span className={`status ${u.state === 'up' ? 'OK' : 'ALERT'}`}>{u.state}</span></td>
              <td>{u.count}</td><td>{formatTime(u.last_ok_at)}</td><td>{formatTime(u.last_fail_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.upstreams.length === 0 && <p>ยังไม่มีคำตอบจาก upstream</p>}
    </>
  );
}
