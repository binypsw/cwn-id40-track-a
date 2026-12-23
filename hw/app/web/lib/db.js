import pg from 'pg';

// One pool per process, kept across dev reloads.
const pool = globalThis.sitegatePool ??= new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 12,
}).on('error', error => console.error('[db]', error.message));

export const query = (text, params) => pool.query(text, params);

// fn returns the value to commit. Throwing rolls everything back.
export async function tx(fn) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(e => { broken = e; });
    throw error;
  } finally {
    client.release(broken);
  }
}

// G6 and telemetry-pending share this definition.
export const PENDING_NORMAL_SQL = `SELECT count(*)::int AS pending FROM items
  WHERE urgent = false AND status IN ('QUEUED','PROCESSING')`;
