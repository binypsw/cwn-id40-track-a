import { PENDING_NORMAL_SQL, query } from './db.js';
import { bangkokDate, reportRow } from './rules.js';
import { upstreamState } from './upstream.js';

const ITEM_SQL = `SELECT i.id::int, i.batch_id::int, i.filename, i.unit, i.urgent, i.status, i.original_status,
    i.seq, i.attempts, i.x_upstream, i.x_request_id, i.p, i.nh, i.nm, i.nv, i.last_error, i.received_at,
    COALESCE((SELECT json_agg(json_build_object('id', o.id, 'old_status', o.old_status, 'new_status', o.new_status,
        'reason', o.reason, 'by', u.username, 'at', o.created_at) ORDER BY o.id)
      FROM overrides o JOIN users u ON u.id = o.user_id WHERE o.item_id = i.id), '[]') AS overrides
  FROM items i`;

// G12: staff rows are filtered by the unit of the session, never by a parameter.
export async function listItems(user) {
  const { rows } = await query(`${ITEM_SQL} WHERE $1::text IS NULL OR i.unit = $1 ORDER BY i.id DESC`,
    [user.role === 'staff' ? user.unit : null]);
  return rows;
}

export async function getItem(id) {
  return (await query(`${ITEM_SQL} WHERE i.id = $1`, [id])).rows[0];
}

export function reportDate(value) {
  if (!value) return bangkokDate(Date.now());
  const date = new Date(`${value}T00:00:00Z`);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01'
    && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  return valid ? value : null;
}

// G9: the day is the Thai day of received_at, statuses are the current ones.
export async function dailyReport(date) {
  const count = status => `count(i.id) FILTER (WHERE i.status = '${status.toUpperCase()}') AS ${status}`;
  const { rows } = await query(`SELECT u.unit, ${['ok', 'warn', 'alert', 'invalid', 'error'].map(count).join(', ')}
    FROM (VALUES ('U1'), ('U2')) AS u(unit)
    LEFT JOIN items i ON i.unit = u.unit
      AND i.received_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Bangkok')
      AND i.received_at < (($1::date + 1)::timestamp AT TIME ZONE 'Asia/Bangkok')
    GROUP BY u.unit ORDER BY u.unit`, [date]);
  return rows.map(reportRow);
}

export async function telemetry() {
  const [normal, urgent, state, stats] = await Promise.all([
    query(PENDING_NORMAL_SQL),
    query(`SELECT count(*)::int AS pending FROM items WHERE urgent AND status IN ('QUEUED','PROCESSING')`),
    query('SELECT paused, last_seq FROM dispatcher_state WHERE id = 1'),
    query('SELECT *, now() AS now FROM upstream_stats ORDER BY addr'),
  ]);
  return {
    pending_normal: normal.rows[0].pending,
    pending_urgent: urgent.rows[0].pending,
    ...state.rows[0],
    upstreams: stats.rows.map(row => ({
      addr: row.addr,
      state: upstreamState(row, stats.rows, row.now.getTime()),
      count: row.response_count,
      last_ok_at: row.last_ok_at,
      last_fail_at: row.last_fail_at,
    })),
  };
}
