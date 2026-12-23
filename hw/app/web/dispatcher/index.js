// Outbox dispatcher (G4, G5). Picks are serialized by the dispatcher_state row
// lock; HTTP calls run in DISPATCH_CONCURRENCY parallel workers.
import { setTimeout as sleep } from 'node:timers/promises';
import { query, tx } from '../lib/db.js';
import { attemptOutcome, chooseUrgent, MAX_ATTEMPTS, nextAttempt, TIMEOUT_MS } from '../lib/rules.js';
import { upstreamResults } from '../lib/upstream.js';

const positive = (value, fallback) => (Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback);
const BASE_URL = (process.env.AI_BASE_URL || 'http://nginx:8080').replace(/\/+$/, '');
const TIMEOUT = Math.min(positive(process.env.AI_TIMEOUT_MS, TIMEOUT_MS), TIMEOUT_MS);
const WORKERS = positive(process.env.DISPATCH_CONCURRENCY, 4);
const POLL_MS = 250;
const LEASE = "now() + interval '75 seconds'";
let stopping = false;

// G4: choose the group first, then its oldest row. If that row is locked, give
// up this round; falling back to the other group would break the 4:1 order.
const pick = () => tx(async db => {
  const { rows: [state] } = await db.query('SELECT paused, last_seq, urgent_streak FROM dispatcher_state WHERE id = 1 FOR UPDATE');
  const { rows: [has] } = await db.query(`SELECT
    EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = true) AS urgent,
    EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = false) AS normal`);
  const urgent = chooseUrgent(has.urgent, has.normal, state.urgent_streak, state.paused);
  if (urgent === null) return null;
  const { rows: [item] } = await db.query(`SELECT id, seq, attempts, filename FROM items
    WHERE status = 'QUEUED'
      AND id = (SELECT id FROM items WHERE status = 'QUEUED' AND urgent = $1
        ORDER BY received_at, batch_id, id LIMIT 1)
    FOR UPDATE SKIP LOCKED`, [urgent]);
  if (!item) return null;
  // A requeued item keeps its first number, so it must not move the 4:1 counter:
  // G4 is measured on data-seq, i.e. on first picks only.
  const fresh = item.seq === null;
  const seq = fresh ? state.last_seq + 1 : item.seq;
  const streak = urgent ? state.urgent_streak + 1 : 0;
  await db.query(`UPDATE items SET status = 'PROCESSING', seq = $2, picked_at = now(), lease_until = ${LEASE}
    WHERE id = $1`, [item.id, seq]);
  await db.query(`UPDATE dispatcher_state SET last_seq = $1, urgent_streak = $2, updated_at = now() WHERE id = 1`,
    [fresh ? seq : state.last_seq, fresh ? streak : state.urgent_streak]);
  return item;
});

async function send(item, blob, attempt) {
  const startedAt = new Date();
  const start = performance.now();
  const result = { startedAt, httpStatus: 0, upstream: null, requestId: null, body: null, error: null };
  try {
    const response = await fetch(`${BASE_URL}/v1/detect`, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        Authorization: `Bearer ${process.env.AI_API_KEY ?? ''}`,
        'Content-Type': 'application/json',
        'X-Item-Id': String(item.id),
        'X-Attempt': String(attempt),
      },
      body: JSON.stringify({
        item_id: String(item.id), filename: item.filename, mime: blob.mime,
        image_b64: blob.data.toString('base64'),
      }),
    });
    result.httpStatus = response.status;
    result.upstream = response.headers.get('x-upstream');
    result.requestId = response.headers.get('x-request-id');
    const text = await response.text();
    if (response.status === 200) result.body = JSON.parse(text);
    else result.error = `HTTP ${response.status}`;
  } catch (error) {
    // Timeout or connection loss before the full body arrived is not a 200.
    if (!(error instanceof SyntaxError)) result.httpStatus = 0;
    result.error = error.name === 'TimeoutError' ? 'timeout' : `${error.name}: ${error.cause?.code ?? error.message}`.slice(0, 300);
  }
  result.elapsedMs = performance.now() - start;
  if (result.httpStatus === 401) console.error('[dispatcher] 401 from NGINX: check AI_API_KEY');
  return result;
}

// Store one attempt. Returns false when the item no longer belongs to us
// (test reset): then nothing is written, not even upstream_stats.
const record = (item, attempt, result) => tx(async db => {
  const answer = result.body?.answer;
  const status = attemptOutcome({ attempt, httpStatus: result.httpStatus, elapsedMs: result.elapsedMs, answer });
  const decided = status !== 'PROCESSING' && status !== 'ERROR';
  const error = decided ? null : result.error ?? 'invalid answer';
  const { rowCount } = await db.query(`UPDATE items SET status = $2,
      original_status = CASE WHEN $2 = 'PROCESSING' THEN original_status ELSE COALESCE(original_status, $2) END,
      p = $3, nh = $4, nm = $5, nv = $6, raw = $7, x_upstream = $8, x_request_id = $9, last_error = $10,
      finished_at = CASE WHEN $2 = 'PROCESSING' THEN NULL ELSE now() END,
      lease_until = CASE WHEN $2 = 'PROCESSING' THEN ${LEASE} ELSE NULL END
    WHERE id = $1 AND status = 'PROCESSING' AND attempts = $11`,
  [item.id, status, ...(decided ? [answer.P, answer.NH, answer.NM, answer.NV, JSON.stringify(result.body.raw ?? null)]
    : [null, null, null, null, null]), result.upstream, result.requestId, error, attempt]);
  if (!rowCount) return false;
  await db.query(`INSERT INTO attempts (item_id, attempt_no, started_at, finished_at, http_status, x_upstream, x_request_id, latency_ms, error)
    VALUES ($1, $2, $3, now(), $4, $5, $6, $7, $8)`,
  [item.id, attempt, result.startedAt, result.httpStatus, result.upstream, result.requestId, Math.round(result.elapsedMs), error]);
  // Fixed address order, so parallel workers cannot deadlock on two rows.
  const seen = upstreamResults(result.upstream, result.httpStatus).sort((a, b) => a.addr.localeCompare(b.addr));
  for (const { addr, ok } of seen) {
    await db.query(`INSERT INTO upstream_stats AS s (addr, response_count, last_result, last_ok_at, last_fail_at)
      VALUES ($1, $2::int, $3, CASE WHEN $2 = 1 THEN now() END, CASE WHEN $2 = 0 THEN now() END)
      ON CONFLICT (addr) DO UPDATE SET response_count = s.response_count + EXCLUDED.response_count,
        last_result = EXCLUDED.last_result,
        last_ok_at = COALESCE(EXCLUDED.last_ok_at, s.last_ok_at),
        last_fail_at = COALESCE(EXCLUDED.last_fail_at, s.last_fail_at)`, [addr, ok ? 1 : 0, ok ? 'ok' : 'fail']);
  }
  return status === 'PROCESSING';
});

// PostgreSQL rejected the values (class 22, e.g. \u0000 in raw), so the first
// transaction surely rolled back. Store the same attempt again without the
// upstream's text; a valid answer stays valid (G5). Other errors, such as a lost
// connection, may hide a finished COMMIT: leave those to the lease.
async function recordSafely(item, attempt, result) {
  try {
    return await record(item, attempt, result);
  } catch (error) {
    if (!/^22/.test(error.code ?? '')) throw error;
    console.error(`[dispatcher] item ${item.id} attempt ${attempt}: unstorable response (${error.code})`);
    const note = `unstorable response (${error.code})`;
    return record(item, attempt, {
      ...result,
      body: result.body && { answer: result.body.answer, raw: { dropped: note } },
      error: result.error && note,
    });
  }
}

async function handle(item) {
  const { rows: [blob] } = await query('SELECT data, mime FROM item_blobs WHERE item_id = $1', [item.id]);
  if (!blob) return; // reset
  // G5: continue from the stored count, so a recovered item never gets a 4th send.
  for (let attempt = nextAttempt(item.attempts); attempt !== null; attempt = nextAttempt(attempt)) {
    const claimed = await query(`UPDATE items SET attempts = $2, lease_until = ${LEASE}
      WHERE id = $1 AND status = 'PROCESSING' AND attempts = $2 - 1`, [item.id, attempt]);
    if (!claimed.rowCount) return;
    if (!await recordSafely(item, attempt, await send(item, blob, attempt))) return;
    await sleep(300 * attempt);
  }
}

async function worker() {
  while (!stopping) {
    try {
      const item = await pick();
      if (item) await handle(item);
      else await sleep(POLL_MS);
    } catch (error) {
      console.error('[dispatcher]', error.message);
      await sleep(1000);
    }
  }
}

// Items whose worker died: back to the queue, or ERROR once all attempts are used.
async function reaper() {
  while (!stopping) {
    try {
      const { rowCount } = await query(`UPDATE items SET
          status = CASE WHEN attempts < $1 THEN 'QUEUED' ELSE 'ERROR' END,
          original_status = CASE WHEN attempts < $1 THEN original_status ELSE COALESCE(original_status, 'ERROR') END,
          finished_at = CASE WHEN attempts < $1 THEN NULL ELSE now() END,
          last_error = 'lease expired', lease_until = NULL
        WHERE status = 'PROCESSING' AND lease_until < now()`, [MAX_ATTEMPTS]);
      if (rowCount) console.log(`[dispatcher] recovered ${rowCount} expired item(s)`);
    } catch (error) {
      console.error('[dispatcher] reaper', error.message);
    }
    await sleep(10_000, undefined, { ref: false });
  }
}

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { stopping = true; });
console.log(`[dispatcher] ${WORKERS} workers -> ${BASE_URL}`);
reaper();
await Promise.all(Array.from({ length: WORKERS }, worker));
process.exit(0);
