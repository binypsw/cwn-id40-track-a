// DESIGN 6.5: which upstream answered and which ones NGINX failed to reach.
const ADDRESS = /^\d+\.\d+\.\d+\.\d+:\d+$/;
export const UP_WINDOW_MS = 30_000;

export function upstreamResults(header, httpStatus) {
  const tried = (header ?? '').split(/, | : /).map(s => s.trim()).filter(Boolean);
  return tried
    .map((addr, i) => ({
      addr,
      ok: i === tried.length - 1 && httpStatus > 0 && httpStatus !== 502 && httpStatus !== 504,
    }))
    .filter(({ addr }) => ADDRESS.test(addr));
}

export function upstreamState(row, rows, now) {
  const recent = r => r.last_ok_at !== null && now - new Date(r.last_ok_at) <= UP_WINDOW_MS;
  if (row.last_result === 'fail') return 'down';
  return !recent(row) && rows.some(r => r !== row && recent(r)) ? 'down' : 'up';
}
