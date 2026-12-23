'use client';
import { useState } from 'react';
import { post, useReady } from '../client.js';

export default function LoginForm() {
  const ready = useReady();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    const result = await post('/api/auth/login', { username: form.get('username'), password: form.get('password') });
    if (result.ok) return window.location.assign(result.body.home);
    setError(result.message);
    setBusy(false);
  }
  return (
    <form method="post" onSubmit={submit}>
      <label>ชื่อผู้ใช้<input name="username" autoComplete="username" data-testid="login-username" /></label>
      <label>รหัสผ่าน<input name="password" type="password" autoComplete="current-password" data-testid="login-password" /></label>
      {error && <p role="alert" className="error" data-testid="login-error">{error}</p>}
      <button disabled={!ready || busy} data-testid="login-submit">เข้าสู่ระบบ</button>
    </form>
  );
}
