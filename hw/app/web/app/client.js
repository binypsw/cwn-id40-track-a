'use client';
import { useEffect, useState } from 'react';

// False until React has attached its handlers; buttons stay disabled until then.
export function useReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready;
}

// Re-fetch url every ms, one request at a time. Lost permission -> /login.
export function usePolling(url, initial, ms) {
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  async function refresh() {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (response.status === 401 || response.status === 403) return window.location.assign('/login');
      if (!response.ok) throw new Error(String(response.status));
      setData(await response.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  useEffect(() => {
    let timer;
    let active = true;
    const loop = async () => {
      await refresh();
      if (active) timer = setTimeout(loop, ms);
    };
    timer = setTimeout(loop, ms);
    return () => { active = false; clearTimeout(timer); };
  }, [url, ms]);
  return { data, failed, refresh };
}

// Returns { ok, body, message }; network failures become a message too.
export async function post(url, body) {
  try {
    const form = body instanceof FormData;
    const response = await fetch(url, {
      method: 'POST',
      headers: form ? undefined : { 'Content-Type': 'application/json' },
      body: form ? body : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, body: data, message: data.error?.message ?? `ทำรายการไม่สำเร็จ (HTTP ${response.status})` };
  } catch {
    return { ok: false, body: {}, message: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่' };
  }
}

const thaiTime = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'medium' });
export const formatTime = value => (value ? thaiTime.format(new Date(value)) : '—');
