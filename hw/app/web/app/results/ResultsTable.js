'use client';
import { useEffect, useRef, useState } from 'react';
import { formatTime, post, usePolling, useReady } from '../client.js';

const LABEL = {
  QUEUED: 'รอตรวจ', PROCESSING: 'กำลังตรวจ', OK: 'ปกติ', WARN: 'เตือน',
  ALERT: 'ต้องจัดการทันที', INVALID: 'ใช้ไม่ได้', ERROR: 'ตรวจไม่สำเร็จ',
};
const EDITABLE = ['OK', 'WARN', 'ALERT', 'INVALID'];

export default function ResultsTable({ initial, canOverride }) {
  const ready = useReady();
  const { data: { items }, failed, refresh } = usePolling('/api/items', initial, 1000);
  const [editing, setEditing] = useState(null);
  return (
    <>
      <p>{items.length} รูป{failed && <span className="error"> · อัปเดตไม่สำเร็จ กำลังลองใหม่</span>}</p>
      <div className="scroll">
        <table>
          <thead><tr>
            <th>ลำดับ</th><th>ไฟล์</th><th>ไซต์</th><th>สถานะ</th><th>คน</th><th>ไม่ใส่หมวก</th><th>ไม่ใส่หน้ากาก</th>
            <th>ไม่ใส่เสื้อ</th><th>ส่งตรวจ</th><th>upstream</th><th>เวลารับ (ไทย)</th>{canOverride && <th>แก้ผล</th>}
          </tr></thead>
          <tbody>
            {items.map(item => (
              <tr key={item.id} data-testid="result-row" data-item={item.filename} data-unit={item.unit}
                data-urgent={String(item.urgent)} data-status={item.status} data-original-status={item.original_status ?? ''}
                data-seq={item.seq ?? ''} data-attempts={item.attempts} data-upstream={item.x_upstream ?? ''}
                data-request-id={item.x_request_id ?? ''}>
                <td>{item.seq ?? '—'}</td>
                <td>{item.filename}{item.urgent && <span className="tag">ด่วน</span>}
                  {item.overrides.length > 0 && (
                    <ul className="history" data-testid="override-history">
                      {item.overrides.map(o => (
                        <li key={o.id}>เดิม {o.old_status} → {o.new_status} โดย {o.by} เมื่อ {formatTime(o.at)} เหตุผล: {o.reason}</li>
                      ))}
                    </ul>
                  )}
                </td>
                <td>{item.unit}</td>
                <td title={item.last_error ?? undefined}><span className={`status ${item.status}`}>{item.status}</span> {LABEL[item.status]}</td>
                <td>{item.p ?? '—'}</td><td>{item.nh ?? '—'}</td><td>{item.nm ?? '—'}</td><td>{item.nv ?? '—'}</td>
                <td>{item.attempts} ครั้ง</td><td>{item.x_upstream ?? '—'}</td><td>{formatTime(item.received_at)}</td>
                {canOverride && <td><button type="button" disabled={!ready} data-testid="override-open" onClick={() => setEditing(item)}>แก้ผล</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <OverrideDialog item={editing} onClose={() => setEditing(null)} onSaved={refresh} />}
    </>
  );
}

function OverrideDialog({ item, onClose, onSaved }) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current.showModal(); }, []);
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    const result = await post(`/api/items/${item.id}/override`, { status: form.get('status'), reason: form.get('reason') });
    if (result.ok) {
      await onSaved();
      return onClose();
    }
    setError(result.message);
    setBusy(false);
  }
  return (
    <dialog ref={dialog} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>แก้ผล {item.filename}</h2>
        <label>สถานะใหม่
          <select name="status" defaultValue={EDITABLE.includes(item.status) ? item.status : 'OK'} data-testid="override-status">
            {EDITABLE.map(status => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label>เหตุผล (อย่างน้อย 10 ตัวอักษร)<textarea name="reason" rows={3} data-testid="override-reason" /></label>
        {error && <p role="alert" className="error" data-testid="override-error">{error}</p>}
        <button disabled={busy} data-testid="override-submit">บันทึก</button>{' '}
        <button type="button" className="link" onClick={onClose}>ยกเลิก</button>
      </form>
    </dialog>
  );
}
