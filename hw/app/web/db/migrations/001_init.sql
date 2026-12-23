CREATE TABLE IF NOT EXISTS users (
  id bigserial PRIMARY KEY,
  username text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('staff','reviewer','admin')),
  unit text CHECK (unit IN ('U1','U2')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'staff') = (unit IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_sha256 text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS batches (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  unit text NOT NULL CHECK (unit IN ('U1','U2')),
  urgent boolean NOT NULL,
  n_items int NOT NULL CHECK (n_items BETWEEN 1 AND 30),
  received_at timestamptz NOT NULL DEFAULT now()
);
-- items is the Outbox: one row per image.
CREATE TABLE IF NOT EXISTS items (
  id bigserial PRIMARY KEY,
  batch_id bigint NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  unit text NOT NULL CHECK (unit IN ('U1','U2')),
  filename text NOT NULL,
  size_bytes int NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
  urgent boolean NOT NULL,
  status text NOT NULL DEFAULT 'QUEUED'
    CHECK (status IN ('QUEUED','PROCESSING','OK','WARN','ALERT','INVALID','ERROR')),
  original_status text CHECK (original_status IN ('OK','WARN','ALERT','INVALID','ERROR')),
  seq int,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3), -- G5
  p int, nh int, nm int, nv int,
  raw jsonb,
  x_upstream text, x_request_id text, last_error text,
  received_at timestamptz NOT NULL,
  picked_at timestamptz, lease_until timestamptz, finished_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS items_seq_uq ON items (seq) WHERE seq IS NOT NULL;
CREATE INDEX IF NOT EXISTS items_queue_idx ON items (urgent, id) WHERE status = 'QUEUED';
CREATE INDEX IF NOT EXISTS items_pending_normal_idx ON items (id)
  WHERE urgent = false AND status IN ('QUEUED','PROCESSING');
CREATE INDEX IF NOT EXISTS items_report_idx ON items (received_at, unit);
CREATE INDEX IF NOT EXISTS items_lease_idx ON items (lease_until) WHERE status = 'PROCESSING';
CREATE INDEX IF NOT EXISTS items_batch_idx ON items (batch_id);
CREATE TABLE IF NOT EXISTS item_blobs (
  item_id bigint PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  data bytea NOT NULL,
  mime text NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  id bigserial PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  attempt_no smallint NOT NULL CHECK (attempt_no BETWEEN 1 AND 3),
  started_at timestamptz NOT NULL, finished_at timestamptz,
  http_status int, x_upstream text, x_request_id text, latency_ms int, error text,
  UNIQUE (item_id, attempt_no)
);
-- Append-only audit trail (G8); only the test reset removes rows.
CREATE TABLE IF NOT EXISTS overrides (
  id bigserial PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  old_status text NOT NULL,
  new_status text NOT NULL CHECK (new_status IN ('OK','WARN','ALERT','INVALID')),
  reason text NOT NULL,
  user_id bigint NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS overrides_item_idx ON overrides (item_id, id);
CREATE TABLE IF NOT EXISTS dispatcher_state (
  id smallint PRIMARY KEY CHECK (id = 1),
  paused boolean NOT NULL DEFAULT false,
  last_seq int NOT NULL DEFAULT 0,
  urgent_streak int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO dispatcher_state (id) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS upstream_stats (
  addr text PRIMARY KEY,
  response_count int NOT NULL DEFAULT 0,
  last_result text CHECK (last_result IN ('ok','fail')),
  last_ok_at timestamptz, last_fail_at timestamptz
);
