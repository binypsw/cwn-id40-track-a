'use client';
import { useRef, useState } from 'react';
import { post, useReady } from '../client.js';

// No client-side rules: the server decides and its message is shown (DESIGN D9).
export default function SubmitForm() {
  const ready = useReady();
  const files = useRef(null);
  const urgent = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  async function submit(event) {
    event.preventDefault();
    const form = new FormData();
    for (const file of files.current.files) form.append('files', file);
    form.append('urgent', String(urgent.current.checked));
    setBusy(true);
    setError('');
    setSent(null);
    const result = await post('/api/batches', form);
    if (result.ok) {
      setSent(result.body);
      event.target.reset();
    } else {
      setError(result.message);
    }
    setBusy(false);
  }
  return (
    <form method="post" encType="multipart/form-data" onSubmit={submit}>
      <label>เลือกรูป<input ref={files} type="file" multiple accept=".jpg,.jpeg,.png" data-testid="submit-files" /></label>
      <label className="check"><input ref={urgent} type="checkbox" data-testid="submit-urgent" /> งานด่วน (ทีมยืนรอหน้าประตู)</label>
      {error && <p role="alert" className="error" data-testid="submit-error">{error}</p>}
      {sent && <p role="status" className="success" data-testid="submit-ok">รับแล้ว {sent.n} รูป{sent.urgent ? ' (ด่วน)' : ''} · <a href="/results">ดูผลตรวจ</a></p>}
      <button disabled={!ready || busy} data-testid="submit-send">{busy ? 'กำลังส่ง…' : 'ส่งตรวจ'}</button>
    </form>
  );
}
