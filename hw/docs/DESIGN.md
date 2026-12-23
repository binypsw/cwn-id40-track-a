# DESIGN · SiteGate (แทร็ก A ข้อ 7)

ป้ายเครื่อง `hw-40a-jfk4by` · เลขผู้สอบ 40 · ขั้น A3
อ้างอิง: [`REQUIREMENTS.md`](REQUIREMENTS.md) (FR-01..21 · BR-G1..G12 · BR-R1..R4 · NFR-01..12) · [`USER-STORIES.md`](USER-STORIES.md) (US-01..27 · Q01–Q26) · `07_sitegate.md` · กติกากลางและข้อกำหนดของเว็บเพื่อการตรวจ

| หัวข้อ | เนื้อหา | เกณฑ์ที่ตอบ |
|---|---|---|
| [0](#0-หลักการออกแบบและการตัดสินใจหลัก) | หลักการและการตัดสินใจหลัก | — |
| [1](#1-architecture) | **Architecture** (Mermaid) · ส่วนประกอบ · ตัวแปรแวดล้อม | A3a |
| [2](#2-er-diagram-และ-schema-ของ-postgresql) | **ER** (Mermaid) · ตาราง · DDL หลัก | A3a |
| [3](#3-sequence-เส้นทางของงาน-1-ชุด) | **Sequence** (Mermaid) ของงาน 1 ชุดและการแก้ผล | A3a |
| [4](#4-state-ของรายการและของ-dispatcher) | **State** (Mermaid) ของรายการ และของ Dispatcher | A3a |
| [5](#5-การออกแบบ-outbox-และ-dispatcher-g3g6) | **Outbox + Dispatcher: G3 · G4 · G5 · G6** | A3b |
| [6](#6-api-contract-dispatcher--nginx--upstream) | **API contract Dispatcher ↔ NGINX ↔ upstream** · config NGINX · พฤติกรรม mock | A3b |
| [7](#7-api-ภายในของเว็บ) | API ภายในของเว็บ (Route Handler) | — |
| [8](#8-กติกาที่คิดในเว็บ-r1r4--g7--g8--g9g11--g12) | การคิดกติกา R1–R4 · G7 · G8 · G9–G11 · G12 | — |
| [9](#9-ข้อกำหนดของเว็บเพื่อการตรวจ-5-ส่วน) | **ข้อกำหนดของเว็บเพื่อการตรวจ ครบ 5 ส่วน** (data-testid · build-stamp) | A3c |
| [10](#10-ความปลอดภัย) | ความปลอดภัย | NFR-06 |
| [11](#11-ตาราง-requirement--design) | ตาราง Requirement → Design | — |
| [12](#12-สมมติฐานและข้อที่ต้องตรวจตอน-build) | สมมติฐานและข้อที่ต้องตรวจตอน Build | — |

---

## 0. หลักการออกแบบและการตัดสินใจหลัก

| # | การตัดสินใจ | เหตุผล | Requirement |
|---|---|---|---|
| D1 | **ตาราง `items` คือ Outbox** (1 แถว = 1 รูป) ไม่มีโบรกเกอร์ข้อความ · Dispatcher หยิบงานด้วย `FOR UPDATE SKIP LOCKED` | ตามโจทย์กลาง · ข้อมูลรายการกับคิวอยู่ใน transaction เดียวกัน จึงไม่หายและไม่ซ้ำ | FR-05 · FR-06 · NFR-08 |
| D2 | **Dispatcher รันใน container `web`** เป็น process Node แยก (`node dispatcher.js`) ที่ start พร้อม `next start` | compose ต้องมี service ชื่อ `web` `db` `nginx` `mock-ai-0` `mock-ai-1` เท่านั้น · สถานะ paused/seq เก็บใน DB จึงไม่ผูกกับ process | FR-06 · FR-18 |
| D3 | **การหยิบ (pick) ทำทีละรายการแบบ serialize** ด้วยการล็อกแถวเดียว `dispatcher_state` · การส่ง HTTP ทำพร้อมกัน `DISPATCH_CONCURRENCY` (ค่าเริ่ม 4) worker | ลำดับ `data-seq` ต้องตรง G4 แม้มีหลาย worker · ส่งพร้อมกันทำให้ 30 รูปเสร็จใน < 60 s และ least_conn กระจายได้ทั้ง 2 upstream | BR-G4 · NFR-07 · NFR-12 |
| D4 | **ลองซ้ำ G5 ทำภายใน claim เดียว** (รายการยังเป็น `PROCESSING` ระหว่างลองครั้งที่ 1→2→3) · เพิ่ม `attempts` ใน DB **ก่อน** ส่งทุกครั้ง · CHECK `attempts ≤ 3` | ไม่มีทางเกิดครั้งที่ 4 · `data-attempts` สะท้อนจำนวนครั้งที่ส่งจริง | BR-G5 · FR-08 |
| D5 | **Dispatcher แนบ `X-Attempt` และ `X-Item-Id`** ทุกคำขอ · mock ใช้ `X-Attempt` ตัดสิน `fail2` | ครั้งที่ 1–3 อาจไปคนละ mock (least_conn) ตัวนับใน memory ของ mock จึงใช้ไม่ได้ | FR-17 · BR-G5 |
| D6 | **G6 ตรวจและ insert ใน transaction เดียว** ภายใต้ `pg_advisory_xact_lock` | 2 ไซต์ส่งพร้อมกันต้องไม่ทำให้คิวปกติเกิน 200 | BR-G6 · NFR-08 |
| D7 | **กติกา R1–R4 · G7 คิดในเว็บ** (`web/lib/rules.js` ไฟล์เดียว ใช้ทั้ง mock และ gpu) · ฝั่ง GPU ส่งกลับ `raw` + `answer` เท่านั้น | ตามโจทย์กลาง · BUG_MODE ใส่ที่จุดเดียว | FR-09 · FR-20 |
| D8 | **ตัวเลขทุกตัวเทียบด้วยจำนวนเต็ม** (R3 · G6 · G9 · G10) · วันของรายงานคิดใน SQL ด้วย `'Asia/Bangkok'` | ไม่มี floating error · ไม่ขึ้นกับ TZ ของ container | NFR-10 |
| D9 | **ไม่มี client-side validation ที่ตัดสินแทน server** หน้า `/submit` ส่งไป API เสมอ แล้วแสดงข้อความที่ server ตอบใน `submit-error` | ชุดทดสอบตรวจรหัส 429 และ `Retry-After` ที่ API · ตัดสินที่เดียวไม่ขัดกัน | FR-03 |
| D10 | **ไม่มี key จริงใน repo** · NGINX อ่าน key จากไฟล์ map ที่ไม่ commit (GPU) หรือจาก env ผ่าน template (mock) | NFR-06 · ห้ามใส่ key/token จริง | NFR-06 |

---

## 1. Architecture

```mermaid
flowchart LR
    BR["เบราว์เซอร์<br/>staff1 · staff2 · reviewer1 · admin1"]

    subgraph LOCAL["เครื่องเรา · docker compose · hw/app"]
        subgraph WEBC["service web · Next.js พอร์ต 3430"]
            UI["หน้าเว็บ<br/>/login /submit /results /report /telemetry<br/>build-stamp ทุกหน้า"]
            API["Route Handlers /api/*<br/>ตรวจสิทธิ์ G12 · ตรวจชุด G1 G2 G3 G6<br/>แก้ผล G8 · รายงาน G9 G10 G11"]
            RULES["lib/rules.js<br/>R1-R4 + G7 · BUG_MODE hook"]
            DISP["Dispatcher process<br/>pick ตาม G4 · ส่ง HTTP · ลองซ้ำ G5<br/>DISPATCH_CONCURRENCY workers"]
        end
        DB[("service db<br/>PostgreSQL 16<br/>items = Outbox")]
        subgraph MOCK["โหมดจำลอง AI_MODE=mock"]
            NGM["service nginx พอร์ต 8080<br/>API key · least_conn · failover<br/>X-Upstream · X-Request-Id"]
            M0["service mock-ai-0<br/>พอร์ต 8101"]
            M1["service mock-ai-1<br/>พอร์ต 8201"]
            LOGS[/"hw/app/logs/nginx_access.log"/]
        end
    end

    subgraph GPU["เครื่องที่เช่า Vast.ai · 1 โหนด x 2 GPU · AI_MODE=gpu"]
        NGG["NGINX พอร์ต 8080<br/>พอร์ตเดียวที่เปิดออกอินเทอร์เน็ต"]
        subgraph GPU0["กลุ่ม GPU 0 · CUDA_VISIBLE_DEVICES=0"]
            U0["FastAPI + micro-batching<br/>YOLO11s best.pt<br/>127.0.0.1:8101-8104"]
        end
        subgraph GPU1["กลุ่ม GPU 1 · CUDA_VISIBLE_DEVICES=1"]
            U1["FastAPI + micro-batching<br/>YOLO11s best.pt<br/>127.0.0.1:8201-8204"]
        end
        TOOLS["eval · loadgen<br/>ยิง 127.0.0.1:8080 เสมอ"]
        SLOG[/"results/serving/nginx_access.log<br/>nginx_error.log"/]
    end

    BR -->|"HTTP 3430 · cookie sg_session"| UI
    UI --> API
    API -->|"SQL transaction"| DB
    API --> RULES
    DISP -->|"FOR UPDATE SKIP LOCKED"| DB
    DISP --> RULES
    DISP -->|"POST /v1/detect + Bearer AI_API_KEY"| NGM
    DISP -.->|"AI_MODE=gpu · AI_BASE_URL จาก .env"| NGG
    NGM --> M0
    NGM --> M1
    NGM --> LOGS
    NGG --> U0
    NGG --> U1
    NGG --> SLOG
    TOOLS --> NGG
```

**ข้อสังเกตที่ออกแบบตาม:** เครื่องที่เช่าเรียกกลับเครื่องเราไม่ได้ → Dispatcher เป็นฝ่ายเรียก NGINX เสมอ (pull จาก Outbox แล้ว push ไป NGINX) · ที่อยู่เครื่องเช่าเปลี่ยนทุกครั้ง → อ่าน `AI_BASE_URL` และ `AI_API_KEY` จาก `.env` · โหมด mock กับโหมด gpu ต่างกันเฉพาะ `AI_BASE_URL` (โค้ดเว็บ/Dispatcher/กติกาเป็นชุดเดียว)

### 1.1 ส่วนประกอบ

| ส่วน | ที่อยู่ในโฟลเดอร์ | อยู่ที่ | หน้าที่ |
|---|---|---|---|
| `web` (Next.js App Router · Node 20) | `hw/app/web/` | เครื่องเรา `:3430` | หน้าเว็บทั้งหมด · Route Handler `/api/*` · ตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์ (ทุกหน้า + ทุก handler) · ตรวจชุด G1–G3 · G6 · กติกา R1–R4/G7 · แก้ผล G8 · รายงาน G9–G11 · migration + seed ตอน start |
| Dispatcher | `hw/app/web/dispatcher/` | process ที่ 2 ใน container `web` | pick ตาม G4 · ส่ง HTTP ไป `AI_BASE_URL` · ลองซ้ำ G5 · บันทึกผล · คืนรายการค้าง (lease) · อัปเดต `upstream_stats` |
| `db` (PostgreSQL 16) | volume `dbdata` | เครื่องเรา (ไม่เปิดพอร์ตออก) | บัญชี · session · ชุด · รายการ (Outbox) · รูป · attempt · ประวัติแก้ผล · สถานะ Dispatcher · สถิติ upstream |
| `nginx` (โหมดจำลอง · `nginx:1.27-alpine`) | `hw/app/nginx/mock.conf.template` | เครื่องเรา `:8080` ภายใน network | config เดียวกับโหมด GPU ต่างแค่ upstream · ล็อกไป `hw/app/logs/` |
| `mock-ai-0` · `mock-ai-1` | `hw/app/mock-ai/` (image เดียว ต่างที่ `MOCK_PORT`) | เครื่องเรา `:8101` · `:8201` | API contract เดียวกับ upstream GPU · ตอบจากชื่อไฟล์ (หัวข้อ 6.6) |
| NGINX (โหมด GPU) | `hw/app/ai/serve/nginx.conf` (+ `nginx_c1.conf` `nginx_c2.conf`) | เครื่องเช่า `:8080` | ตรวจ key · `least_conn` · Passive Failover · header · ล็อกรูปแบบกลาง |
| upstream GPU (FastAPI + micro-batching) | `hw/app/ai/serve/` | เครื่องเช่า `127.0.0.1:8101–8104` (GPU 0) · `8201–8204` (GPU 1) | โหลด `best.pt` (หรือ `baseline.pt` ตอนวัด baseline) · รวม batch (`MAX_BATCH`, รอ 5 ms) · ตอบ `raw` + `answer` |
| eval · loadgen | `hw/app/ai/eval/` · `hw/app/ai/loadgen/` | เครื่องเช่า | ใช้ endpoint เดียวกับ Dispatcher ผ่าน `127.0.0.1:8080` · บันทึก `X-Request-Id`/`X-Upstream` ตามที่ได้รับ |

### 1.2 ตัวแปรแวดล้อม (`hw/app/.env.example` · ค่าตัวอย่างเท่านั้น ไม่มีค่าจริง)

| ตัวแปร | ค่าใน `.env.example` (โหมดจำลอง) | ใช้โดย | ความหมาย |
|---|---|---|---|
| `AI_MODE` | `mock` | web · Dispatcher | `mock` หรือ `gpu` · แสดงใน `build-stamp` |
| `AI_BASE_URL` | `http://nginx:8080` | Dispatcher | โหมด gpu = `http://<ip เครื่องเช่า>:<พอร์ตที่ Vast map ให้ 8080>` |
| `AI_API_KEY` | `mock-key-not-secret` | Dispatcher · nginx (mock) | ค่าจริงของโหมด gpu ใส่ใน `.env` ที่ไม่ commit เท่านั้น |
| `AI_TIMEOUT_MS` | `60000` | Dispatcher | timeout ต่อ 1 ครั้ง (G5) |
| `DISPATCH_CONCURRENCY` | `4` | Dispatcher | จำนวน worker ที่ส่ง HTTP พร้อมกัน |
| `ENABLE_TEST_API` · `TEST_KEY` | `1` · `hw-test-key` | web | เปิด `/api/test/*` |
| `BUG_MODE` | `0` | web · Dispatcher | `1` = เปิดบั๊กที่ค่าขอบ 3 กติกา (รายละเอียดใน `BUGS-SECRET.md` เท่านั้น) |
| `MOCK_DELAY_MS` | `200` | mock-ai-0/1 | หน่วงต่อคำขอ |
| `STUDENT_TAG` | `hw-40a-jfk4by` | web · nginx | แสดงใน `build-stamp` |
| `DATABASE_URL` | `postgres://sitegate:sitegate-dev@db:5432/sitegate` | web · Dispatcher | รหัสผ่าน DB ของโหมดจำลอง (ไม่ใช่ความลับ) |
| `POSTGRES_USER` · `POSTGRES_PASSWORD` · `POSTGRES_DB` | `sitegate` · `sitegate-dev` · `sitegate` | db | — |
| `GIT_COMMIT` | (ว่าง) | web | ถ้าว่าง web อ่าน commit จาก `.git` ที่ mount (หัวข้อ 9.4) |
| `VAST_INSTANCE_ID` | (ว่าง) | web | โหมด gpu แสดงใน `build-stamp` |
| `SEED_PASSWORD` | (ว่าง) | web | โหมด gpu ต้องตั้ง · โหมด mock ใช้ `Hw-test-pass` |

### 1.3 `docker-compose.yml` (โครง)

| service | image/build | พอร์ต | depends_on | volume / หมายเหตุ |
|---|---|---|---|---|
| `db` | `postgres:16-alpine` | ไม่เปิดออก | — | `dbdata:/var/lib/postgresql/data` · healthcheck `pg_isready` ทุก 2 s |
| `mock-ai-0` | build `./mock-ai` · `MOCK_PORT=8101` | ภายใน | — | `MOCK_DELAY_MS` จาก `.env` |
| `mock-ai-1` | build `./mock-ai` · `MOCK_PORT=8201` | ภายใน | — | เหมือนกัน (V16 สั่ง `docker compose stop mock-ai-1`) |
| `nginx` | `nginx:1.27-alpine` | `127.0.0.1:8080:8080` (ไว้ debug) | `mock-ai-0` · `mock-ai-1` | `./nginx/mock.conf.template:/etc/nginx/templates/default.conf.template:ro` · `./logs:/var/log/hw` · env `AI_API_KEY` |
| `web` | build `./web` (Next.js standalone) | `3430:3430` | `db` (healthy) · `nginx` | `env_file: .env` · `../../.git:/repo-git:ro` (อ่าน commit) · entrypoint: migrate → seed → `node dispatcher.js &` + `node server.js` (ใช้ `bash` เพราะ `sh` ของบาง image ไม่มี `wait -n` · ถ้าตัวใดตายให้ container ตาย แล้ว `restart: unless-stopped`) |

เวลาเปิดระบบ: build ครั้งแรก ~3–5 นาที (npm ci + next build) < 600 s · `/api/health` ตอบ 200 หลัง migration เสร็จ (หัวข้อ 9.1)

---

## 2. ER Diagram และ schema ของ PostgreSQL

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "logs in"
    USERS ||--o{ BATCHES : "submits"
    BATCHES ||--|{ ITEMS : "contains 1 to 30"
    ITEMS ||--|| ITEM_BLOBS : "image bytes"
    ITEMS ||--o{ ATTEMPTS : "sent 0 to 3 times"
    ITEMS ||--o{ OVERRIDES : "corrected by"
    USERS ||--o{ OVERRIDES : "reviewer edits"
    UPSTREAM_STATS ||--o{ ATTEMPTS : "logical link by x_upstream"

    USERS {
        bigint id PK
        text username UK "staff1 staff2 reviewer1 admin1"
        text password_hash "bcrypt"
        text role "staff or reviewer or admin"
        text unit "U1 or U2 for staff only"
        timestamptz created_at
    }
    SESSIONS {
        text token_sha256 PK "cookie sg_session hashed"
        bigint user_id FK
        timestamptz expires_at
    }
    BATCHES {
        bigint id PK
        bigint user_id FK
        text unit "U1 or U2"
        boolean urgent
        int n_items "1 to 30 or 1 to 5 if urgent"
        timestamptz received_at
    }
    ITEMS {
        bigint id PK "order key within group"
        bigint batch_id FK
        text unit "data-unit"
        text filename "data-item"
        int size_bytes "max 5242880"
        boolean urgent "data-urgent"
        text status "QUEUED PROCESSING OK WARN ALERT INVALID ERROR"
        text original_status "data-original-status first computed"
        int seq UK "data-seq first pick only"
        smallint attempts "data-attempts 0 to 3"
        int p "answer P"
        int nh "answer NH"
        int nm "answer NM"
        int nv "answer NV"
        jsonb raw "raw boxes from model"
        text x_upstream "data-upstream last attempt"
        text x_request_id "data-request-id last attempt"
        text last_error
        timestamptz received_at "report day in Asia Bangkok"
        timestamptz picked_at
        timestamptz lease_until
        timestamptz finished_at
    }
    ITEM_BLOBS {
        bigint item_id PK
        bytea data
        text mime
    }
    ATTEMPTS {
        bigint id PK
        bigint item_id FK
        smallint attempt_no "1 to 3"
        timestamptz started_at
        timestamptz finished_at
        int http_status "0 if connect error or timeout"
        text x_upstream
        text x_request_id
        int latency_ms
        text error
    }
    OVERRIDES {
        bigint id PK
        bigint item_id FK
        text old_status
        text new_status "OK WARN ALERT INVALID"
        text reason "trimmed at least 10 code points"
        bigint user_id FK
        timestamptz created_at
    }
    DISPATCHER_STATE {
        smallint id PK "always 1"
        boolean paused
        int last_seq "reset to 0"
        int urgent_streak "consecutive urgent picks"
        timestamptz updated_at
    }
    UPSTREAM_STATS {
        text addr PK "same text as X-Upstream"
        int response_count "data-count since reset"
        text last_result "ok or fail"
        timestamptz last_ok_at
        timestamptz last_fail_at
    }
```

### 2.1 DDL หลัก (`hw/app/web/db/migrations/001_init.sql`)

```sql
CREATE TABLE users (
  id bigserial PRIMARY KEY,
  username text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('staff','reviewer','admin')),
  unit text CHECK (unit IN ('U1','U2')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'staff') = (unit IS NOT NULL))
);
CREATE TABLE sessions (
  token_sha256 text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE batches (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  unit text NOT NULL CHECK (unit IN ('U1','U2')),
  urgent boolean NOT NULL,
  n_items int NOT NULL CHECK (n_items BETWEEN 1 AND 30),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE items (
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
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),   -- G5: ไม่มีครั้งที่ 4
  p int, nh int, nm int, nv int,
  raw jsonb,
  x_upstream text, x_request_id text, last_error text,
  received_at timestamptz NOT NULL,
  picked_at timestamptz, lease_until timestamptz, finished_at timestamptz
);
CREATE UNIQUE INDEX items_seq_uq      ON items (seq) WHERE seq IS NOT NULL;           -- data-seq ไม่ซ้ำ
CREATE INDEX items_queue_idx          ON items (urgent, id) WHERE status = 'QUEUED';   -- G4 pick
CREATE INDEX items_pending_normal_idx ON items (id) WHERE urgent = false AND status IN ('QUEUED','PROCESSING'); -- G6
CREATE INDEX items_report_idx         ON items (received_at, unit);                   -- G9
CREATE INDEX items_lease_idx          ON items (lease_until) WHERE status = 'PROCESSING';
CREATE TABLE item_blobs (item_id bigint PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, data bytea NOT NULL, mime text NOT NULL);
CREATE TABLE attempts (
  id bigserial PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  attempt_no smallint NOT NULL CHECK (attempt_no BETWEEN 1 AND 3),
  started_at timestamptz NOT NULL, finished_at timestamptz,
  http_status int, x_upstream text, x_request_id text, latency_ms int, error text,
  UNIQUE (item_id, attempt_no)
);
CREATE TABLE overrides (                      -- append-only: ไม่มี UPDATE/DELETE ในโค้ด (ยกเว้น test reset)
  id bigserial PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  old_status text NOT NULL,
  new_status text NOT NULL CHECK (new_status IN ('OK','WARN','ALERT','INVALID')),
  reason text NOT NULL,
  user_id bigint NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE dispatcher_state (
  id smallint PRIMARY KEY CHECK (id = 1),
  paused boolean NOT NULL DEFAULT false,
  last_seq int NOT NULL DEFAULT 0,
  urgent_streak int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO dispatcher_state (id) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE upstream_stats (
  addr text PRIMARY KEY,
  response_count int NOT NULL DEFAULT 0,
  last_result text CHECK (last_result IN ('ok','fail')),
  last_ok_at timestamptz, last_fail_at timestamptz
);
```

หมายเหตุ: migration รันแบบ idempotent (`CREATE ... IF NOT EXISTS` ในไฟล์จริง + ตาราง `schema_migrations`) · seed บัญชี 4 บัญชีด้วย `INSERT ... ON CONFLICT (username) DO NOTHING` · รูปเก็บเป็น `bytea` แยกตาราง เพื่อให้ query หน้า `/results` (≥ 300 แถว) ไม่ต้องอ่านไบต์รูป

---

## 3. Sequence: เส้นทางของงาน 1 ชุด

```mermaid
sequenceDiagram
    autonumber
    actor S as หัวหน้ากะ staff1
    participant W as web /api/batches
    participant DB as PostgreSQL Outbox
    participant D as Dispatcher worker
    participant N as NGINX 8080
    participant U as upstream GPU 0/1 หรือ mock-ai
    actor R as ผู้จัดการ reviewer1

    S->>W: POST multipart files[] + urgent
    W->>W: G12 ต้องเป็น staff · G1 จำนวน 1-30 · G2 ชนิด JPG/PNG และ ≤ 5242880 ไบต์ · G3 ด่วน ≤ 5
    alt ผิด G1 G2 หรือ G3
        W-->>S: 400 + error.code แสดงใน submit-error ไม่บันทึกอะไร
    else ผ่าน
        W->>DB: BEGIN
        opt ชุดปกติ เท่านั้น
            W->>DB: pg_advisory_xact_lock(6006) แล้วนับ P = ปกติ QUEUED + PROCESSING
        end
        alt ชุดปกติ และ P + n > 200
            W->>DB: ROLLBACK
            W-->>S: 429 + Retry-After = max(60, ceil((P+n-200)/8) x 60)
        else รับ
            W->>DB: INSERT batch + n items QUEUED + item_blobs แล้ว COMMIT
            W-->>S: 201 batch_id และจำนวนรูป
        end
    end

    loop ทุก worker ทำงานซ้ำทุก 250 ms ถ้าไม่ paused
        D->>DB: BEGIN · lock dispatcher_state · เลือกกลุ่มตาม G4 · SELECT FOR UPDATE SKIP LOCKED
        DB-->>D: item · seq = last_seq + 1 ครั้งแรก · PROCESSING · COMMIT
        loop attempt k = attempts+1 ถึง 3 จนสำเร็จ (G5)
            D->>DB: attempts = k · lease_until = now + 75 s
            D->>N: POST /v1/detect · Bearer AI_API_KEY · X-Item-Id · X-Attempt k
            N->>N: ตรวจ key ผิดตอบ 401 · เลือก upstream ด้วย least_conn
            N->>U: proxy · เชื่อมต่อไม่ได้หรือ timeout ย้ายไป upstream ถัดไป
            U-->>N: 200 raw + answer
            N-->>D: 200 + X-Upstream + X-Request-Id
            alt 200 และ answer ถูก schema
                D->>D: status = rules(answer) ตาม R1-R4 และ G7
                D->>DB: UPDATE item สถานะสุดท้าย + original_status + INSERT attempt + upstream_stats
            else ไม่ใช่ 200 หรือเกิน 60 s หรือ answer ผิด schema
                D->>DB: INSERT attempt พร้อม error · ถ้า k = 3 ตั้ง ERROR
            end
        end
    end

    S->>W: GET /results ทุก 1 s ระหว่างมีรายการค้าง
    W-->>S: result-row data-status data-seq data-attempts data-upstream data-request-id
    R->>W: POST /api/items/id/override status + reason
    W->>W: G12 ต้องเป็น reviewer · G8 trim แล้ว ≥ 10 code point · รายการต้องมีสถานะสุดท้าย
    alt ผิด
        W-->>R: 400 หรือ 403 หรือ 409 แสดงใน override-error
    else ผ่าน
        W->>DB: BEGIN · SELECT item FOR UPDATE · INSERT overrides old new reason user now · UPDATE items.status · COMMIT
        W-->>R: 200 · data-status ใหม่ · data-original-status คงเดิม
    end
```

---

## 4. State ของรายการและของ Dispatcher

### 4.1 State ของรายการ (`items.status`)

```mermaid
stateDiagram-v2
    direction LR
    [*] --> QUEUED : ชุดผ่าน G1 G2 G3 G6 แล้ว INSERT
    QUEUED --> PROCESSING : Dispatcher หยิบตาม G4 และกำหนด seq ครั้งแรก
    PROCESSING --> PROCESSING : ครั้งที่ k ล้มเหลว และ k น้อยกว่า 3 ลองซ้ำ G5
    PROCESSING --> QUEUED : lease หมดเพราะ worker ล่ม และ attempts น้อยกว่า 3
    PROCESSING --> ERROR : ล้มเหลวครั้งที่ 3 หรือ lease หมดเมื่อ attempts เท่ากับ 3
    PROCESSING --> Decided : HTTP 200 และ answer ถูก schema

    state Decided {
        state rule <<choice>>
        [*] --> rule
        rule --> INVALID : R4 P เท่ากับ 0 หรือ P ตั้งแต่ 16
        rule --> ALERT : R1 NH ตั้งแต่ 1 หรือ R2 NM ตั้งแต่ 2 หรือ R3 NVx100 มากกว่า 50xP
        rule --> WARN : R2 NM เท่ากับ 1 หรือ R3 NVx100 ไม่เกิน 50xP
        rule --> OK : ไม่เข้ากติกาใด
    }

    Decided --> Overridden : reviewer แก้ผล G8
    ERROR --> Overridden : reviewer แก้ผล G8
    Overridden --> Overridden : แก้ซ้ำได้ ทุกครั้งเพิ่มแถว overrides
    note right of Overridden
        status ใหม่เป็น OK WARN ALERT หรือ INVALID
        original_status ไม่เปลี่ยน
        รายงาน G9 ใช้ status ปัจจุบัน
    end note
```

| ช่วงสถานะ | `data-status` | `data-original-status` | `data-seq` | `data-attempts` |
|---|---|---|---|---|
| เพิ่งรับ | `QUEUED` | ว่าง | ว่าง | `0` |
| กำลังส่ง | `PROCESSING` | ว่าง | เลขที่ได้ตอนหยิบครั้งแรก | `1`–`3` |
| ตัดสินแล้ว | `OK`/`WARN`/`ALERT`/`INVALID`/`ERROR` | สถานะแรกที่ระบบคิด (ไม่เปลี่ยนอีก) | คงเดิม | `1`–`3` |
| หลังแก้ผล | สถานะใหม่จาก reviewer | คงเป็นค่าแรก | คงเดิม | คงเดิม |

ลำดับความสำคัญ G7 อยู่ในโค้ดเป็นอันดับเลข `OK=0 < WARN=1 < ALERT=2 < INVALID=3` แล้วเอาค่าสูงสุดของทุกกติกาที่เข้า (หัวข้อ 8.1)

### 4.2 State ของ Dispatcher (`dispatcher_state`)

```mermaid
stateDiagram-v2
    [*] --> RUNNING : web start (paused = false)
    RUNNING --> PAUSED : POST /api/test/dispatcher paused true
    PAUSED --> RUNNING : POST /api/test/dispatcher paused false
    PAUSED --> RUNNING : POST /api/test/reset
    RUNNING --> RUNNING : POST /api/test/reset (last_seq = 0 และ urgent_streak = 0)
    note right of PAUSED
        ไม่ pick รายการใหม่
        รายการที่ PROCESSING อยู่ส่งต่อจนจบ
        รับชุดใหม่ได้ตามปกติ ใช้ทดสอบ G4 และ G6
    end note
```

---

## 5. การออกแบบ Outbox และ Dispatcher (G3–G6)

### 5.1 ภาพรวม Outbox

- **เขียนคิว:** `POST /api/batches` ตรวจครบแล้ว insert `batches` 1 แถว + `items` n แถว (`status='QUEUED'`, `received_at` = เวลาเดียวของชุด) + `item_blobs` ใน **transaction เดียว** · ล้มที่จุดใด rollback ทั้งชุด (ไม่บันทึกรายการใดในชุดนั้น)
- **ลำดับภายในกลุ่ม** ("เรียงตามเวลาที่รับ") = `received_at`, `batch_id`, `id` · รายการในชุดเดียวกันมี `received_at` เท่ากัน จึงเรียงต่อด้วย `id` ตามลำดับไฟล์ที่ผู้ใช้เลือก · ใช้ `id` อย่างเดียวไม่ได้ เพราะสองชุดที่บันทึกพร้อมกันอาจได้ `id` สลับกัน
- **อ่านคิว:** Dispatcher หยิบด้วย `FOR UPDATE SKIP LOCKED` ทีละ 1 รายการ เปลี่ยนเป็น `PROCESSING` แล้ว commit ทันที (ไม่ถือ transaction ค้างระหว่างรอ HTTP)
- **ผลลัพธ์:** เขียนสถานะสุดท้าย + attempt + `upstream_stats` ใน transaction เดียว ด้วยเงื่อนไข `WHERE id = $1 AND status = 'PROCESSING'` · ถ้า 0 แถว (เช่นถูก test reset ระหว่างส่ง) → ทิ้งผลทั้งหมด รวมถึงไม่นับ `upstream_stats` เพื่อให้ `data-count` นับเฉพาะหลัง reset

### 5.2 G3 · งานด่วน (ที่ `POST /api/batches`)

ลำดับการตรวจคงที่ (ข้อแรกที่ผิดเป็นเหตุผลที่แสดง):

| ลำดับ | กติกา | เงื่อนไขปฏิเสธ | HTTP · `error.code` |
|---|---|---|---|
| 1 | G12 | ไม่ล็อกอิน / ไม่ใช่ `staff` | 401 / 403 |
| 2 | G1 | `n = 0` หรือ `n > 30` | 400 `G1_BATCH_SIZE` |
| 3 | G2 | มีไฟล์ที่นามสกุลไม่ใช่ `.jpg` `.jpeg` `.png` (ไม่สนตัวพิมพ์) หรือ `size = 0` หรือ `size > 5,242,880` | 400 `G2_FILE_TYPE` · `G2_FILE_SIZE` |
| 4 | **G3** | `urgent = true` และ `n > 5` | 400 `G3_URGENT_SIZE` |
| 5 | G6 | เฉพาะชุดปกติ: `P + n > 200` | 429 `G6_QUEUE_FULL` + `Retry-After` |

- ค่า `urgent` มาจาก checkbox `submit-urgent` (`"true"`/`"on"` = ด่วน) · ทุกรายการในชุดได้ `items.urgent` เดียวกัน → `data-urgent="true"`/`"false"`
- ค่าขอบ G3: ด่วน 4 → รับ · 5 → รับ · 6 → 400 ไม่บันทึก · ด่วน 0 → 400 จาก G1 · ชุดด่วนไม่ผ่าน G6 (ไม่นับใน P และไม่ถูก 429)
- unit ของรายการมาจาก session (`users.unit`) เสมอ ผู้ส่งเลือกเองไม่ได้ (FR-02)

### 5.3 G4 · ลำดับ 4 : 1 (pick algorithm)

สถานะที่ต้องจำ: `dispatcher_state.urgent_streak` = จำนวนรายการด่วนที่ได้ `seq` ใหม่ **ติดกัน** ล่าสุด (รีเซ็ตเป็น 0 เมื่อรายการปกติได้ `seq` ใหม่ หรือ test reset) · การหยิบรายการที่คืนคิว (มี `seq` แล้ว) ไม่เปลี่ยน `last_seq` และ `urgent_streak`

```mermaid
flowchart TD
    A["worker ว่าง · BEGIN"] --> B["SELECT * FROM dispatcher_state WHERE id = 1 FOR UPDATE"]
    B --> C{"paused?"}
    C -->|ใช่| Z["COMMIT แล้วรอ 250 ms"]
    C -->|ไม่| D{"มีด่วน QUEUED?"}
    D -->|ไม่มี| F{"มีปกติ QUEUED?"}
    D -->|มี| E{"มีปกติ QUEUED<br/>และ urgent_streak ตั้งแต่ 4?"}
    E -->|ไม่| U["หยิบด่วนที่รับก่อนสุด<br/>ถ้า seq ว่าง: urgent_streak + 1"]
    E -->|ใช่| N["หยิบปกติที่รับก่อนสุด<br/>ถ้า seq ว่าง: urgent_streak = 0"]
    F -->|มี| N
    F -->|ไม่มี| Z
    U --> S["seq = COALESCE(seq, last_seq + 1)<br/>status = PROCESSING · picked_at · lease_until<br/>UPDATE dispatcher_state · COMMIT"]
    N --> S
    S --> H["ส่ง HTTP ตาม G5 นอก transaction"]
```

SQL ของการหยิบ (ใน transaction ที่ล็อก `dispatcher_state` แล้ว):

```sql
-- กลุ่มที่เลือก $urgent มาจาก flowchart ข้างบน
SELECT id, seq FROM items
 WHERE status = 'QUEUED'
   AND id = (SELECT id FROM items WHERE status = 'QUEUED' AND urgent = $urgent
              ORDER BY received_at, batch_id, id LIMIT 1)
 FOR UPDATE SKIP LOCKED;                              -- ล็อกเฉพาะแถวแรก ไม่ข้ามไปแถวถัดไป
-- ถ้าไม่ได้แถว (แถวถูกล็อกชั่วคราว) → COMMIT แล้วลองใหม่รอบถัดไป · ห้ามสลับไปหยิบอีกกลุ่ม เพราะจะผิด 4 : 1
UPDATE items SET status = 'PROCESSING',
       seq = COALESCE(seq, $last_seq + 1),           -- data-seq = ลำดับหยิบครั้งแรก
       picked_at = now(), lease_until = now() + interval '75 seconds'
 WHERE id = $id;
UPDATE dispatcher_state
   SET last_seq = last_seq + (CASE WHEN $seq_was_null THEN 1 ELSE 0 END),
       urgent_streak = CASE WHEN NOT $seq_was_null THEN urgent_streak
                            WHEN $urgent THEN urgent_streak + 1 ELSE 0 END,
       updated_at = now()
 WHERE id = 1;
```

- เพราะทุก worker ต้องล็อกแถว `dispatcher_state` ก่อน การหยิบจึงเรียงกันทีละ 1 → `data-seq` ต่อเนื่อง 1, 2, 3, … ไม่ซ้ำ (unique index ยืนยันอีกชั้น) · `SKIP LOCKED` กันกรณีแถวถูกล็อกจากการแก้ผล/reset
- **ค่าขอบ G4:** ด่วนติดกัน 3 + มีปกติรอ → ถัดไปเป็นด่วนได้ · ด่วนติดกัน 4 + มีปกติรอ → ถัดไปต้องเป็นปกติ · ไม่มีปกติรอ → ด่วนติดกันกี่รายการก็ได้
- **สถานการณ์ V9** (หยุด → ปกติ 10 → ด่วน 5 → ด่วน 5 → เปิด): `seq` 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ → ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทั้ง 10 ถูกหยิบก่อนปกติรายการที่ 3 (seq 13) ✔
- รายการที่ถูกคืนคิว (lease หมด) ใช้ `seq` เดิม ไม่ได้เลขใหม่ และไม่เปลี่ยนตัวนับ 4 : 1

### 5.4 G5 · ลองซ้ำไม่เกิน 3 ครั้ง (worker)

```text
k0 = items.attempts + 1        # ปกติ = 1 · รายการที่ถูกคืนคิวหลัง worker ล่ม นับต่อจากเดิม ไม่เริ่ม 1 ใหม่
for k in k0..3:
    UPDATE items SET attempts = k, lease_until = now() + 75s WHERE id = $id AND status = 'PROCESSING'
    (0 แถว → เลิก เพราะถูก reset)
    res = POST AI_BASE_URL/v1/detect  (timeout AI_TIMEOUT_MS = 60000 ด้วย AbortController)
    ok  = res.status == 200 AND JSON parse ได้ AND answer มี P NH NM NV เป็นจำนวนเต็ม 0–999
    TX: INSERT attempts(k, status, x_upstream, x_request_id, latency_ms, error)
        update upstream_stats จาก X-Upstream (หัวข้อ 6.5)
        if ok:   status = rules(answer); original_status = COALESCE(original_status, status)
                 เก็บ p nh nm nv raw x_upstream x_request_id finished_at → COMMIT → จบ
        if k==3: status = 'ERROR'; original_status = COALESCE(original_status, 'ERROR'); last_error → COMMIT → จบ
        else:    last_error → COMMIT
    sleep(backoff[k])   # backoff = 300 ms, 600 ms
```

| เรื่อง | การออกแบบ |
|---|---|
| ล้มเหลว 1 ครั้ง คือ | HTTP ≠ 200 (รวม 401 · 413 · 422 · 500 · 502 · 503 · 504) · เชื่อมต่อไม่ได้ (`http_status = 0`) · เกิน 60 s · body ไม่ใช่ JSON · `answer` ผิด schema/อยู่นอก 0–999 (การตีความข้อ 2 ของ REQUIREMENTS) |
| ไม่มีครั้งที่ 4 | `attempts` เพิ่มก่อนส่งและมี CHECK `≤ 3` · loop เริ่มที่ `attempts + 1` และจบที่ 3 (รายการที่ถูกคืนคิวจึงไม่ได้โควตาใหม่) · reaper ตั้ง `ERROR` ทันทีถ้า `attempts = 3` |
| ค่าขอบ | `fail2` → ครั้ง 1, 2 ได้ 500 · ครั้ง 3 ได้ 200 → สถานะตามชื่อไฟล์ `data-attempts=3` · `poison` → 500 ทั้ง 3 ครั้ง → `ERROR` `data-attempts=3` · รายการอื่นในชุดเดียวกันไม่ได้รับผล (worker อื่นทำต่อ) |
| NGINX ไม่ลองซ้ำแทนเมื่อได้ 500 | `proxy_next_upstream error timeout non_idempotent` **ไม่มี** `http_500` · 500 จึงกลับมาถึง Dispatcher และนับเป็น 1 ครั้งตรงตาม G5 |
| ส่งใหม่หลัง ERROR | ผู้ส่งงานอัปโหลดรูปเดิมเป็นชุดใหม่ = รายการใหม่ `attempts=0` (FR-08) |
| worker ล่ม | reaper (ทุก 10 s ใน Dispatcher และตอน start): `PROCESSING` ที่ `lease_until < now()` → `attempts < 3` คืนเป็น `QUEUED` (seq และ `attempts` เดิม) · `attempts = 3` → `ERROR` |
| เวลาแย่ที่สุด | รวมสูงสุดประมาณ 3 × 60 s + 0.9 s backoff = 180.9 s · lease 75 s ต่ออายุทุกครั้งที่ส่ง จึงเทียบกับ timeout 60 s ของครั้งนั้น ไม่ใช่เวลารวม |

### 5.5 G6 · เพดาน 429

```sql
BEGIN;
SELECT pg_advisory_xact_lock(6006);              -- serialize การรับชุดปกติทั้งระบบ
SELECT count(*) AS p FROM items
 WHERE urgent = false AND status IN ('QUEUED','PROCESSING');
-- ถ้า p + n > 200 → ROLLBACK แล้วตอบ 429
INSERT INTO batches ... ; INSERT INTO items ... ; INSERT INTO item_blobs ... ;
COMMIT;                                          -- ปลดล็อกอัตโนมัติ
```

- `Retry-After` (วินาที จำนวนเต็ม) = `max(60, ((P + n − 200 + 7) div 8) × 60)` (= ⌈(P+n−200)/8⌉ × 60 แบบจำนวนเต็ม)
- **ค่าขอบ:** P + n = 199 → รับ · 200 → รับ · 201 → 429 `Retry-After: 60` · เพิ่ม: 208 → 60 · 209 → 120 · 217 → 180
- ชุดด่วนข้ามขั้นนี้ทั้งหมด (ไม่ล็อก ไม่นับ ไม่ถูก 429) · P นับทั้ง 2 หน่วยงาน · รายการปกติที่ `PROCESSING` ระหว่างลองซ้ำยังนับใน P
- body ของ 429: `{"error":{"code":"G6_QUEUE_FULL","message":"คิวรูปปกติเต็ม (ค้าง P + ใหม่ n = X เกิน 200) ลองใหม่ใน R วินาที","retry_after":R,"pending":P,"n":n}}` · หน้า `/submit` แสดง message ใน `submit-error`
- **ความพร้อมกัน (NFR-08):** P = 180 แล้ว 2 ไซต์ส่งพร้อมกันชุดละ 15 → advisory lock ทำให้ชุดแรกได้ 195 (รับ) ชุดที่สองเห็น P = 195 → 210 > 200 → 429 `Retry-After: 120`
- `telemetry-pending` ใช้ query เดียวกับ P (ค่าตรงกันเสมอ)

### 5.6 Pause · reset · การปลุก worker

| การกระทำ | ผล |
|---|---|
| `POST /api/test/dispatcher {"paused":true}` | `UPDATE dispatcher_state SET paused = true` · worker ที่ถือรายการอยู่ส่งต่อจนจบ · ไม่มีการหยิบใหม่ |
| `{"paused":false}` | `paused = false` · worker หยิบในรอบ poll ถัดไป (≤ 250 ms) |
| `POST /api/test/reset` | transaction เดียว: ล็อก `dispatcher_state` → `DELETE` overrides · attempts · item_blobs · items · batches · upstream_stats → `paused=false, last_seq=0, urgent_streak=0` · **คง** users และ sessions · `items.id` ไม่ restart จึงไม่มีผลค้างจาก worker เก่ามาชนรายการใหม่ |
| ปลุก worker | poll ทุก 250 ms (ง่ายและพอสำหรับ 30 รูป < 60 s) |

---

## 6. API contract: Dispatcher ↔ NGINX ↔ upstream

Contract นี้ใช้เหมือนกันทั้ง Dispatcher (เว็บ) · สคริปต์วัดผล `eval` · `loadgen` · mock-ai · upstream GPU · NGINX ไม่แปลง body

### 6.1 Endpoint

| เรื่อง | ค่า |
|---|---|
| Method + path | `POST {AI_BASE_URL}/v1/detect` |
| Health | `GET {AI_BASE_URL}/v1/health` → `200 {"status":"ok","model":"trained","gpu":0}` (ต้องมี key เช่นกัน) |
| ทางเข้า | NGINX พอร์ต `8080` เท่านั้น · upstream ฟังเฉพาะ `127.0.0.1` (GPU) หรือ network ภายใน compose (mock) |
| ขนาด body สูงสุด | `client_max_body_size 32m` (รูป 5 MB เป็น base64 ≈ 7 MB) |
| timeout | ฝั่งผู้เรียก 60 s · NGINX `proxy_read_timeout 60s` · `proxy_connect_timeout 2s` |

### 6.2 Request

| Header | ค่า | จำเป็น | ใช้ทำอะไร |
|---|---|---|---|
| `Authorization` | `Bearer <AI_API_KEY>` | ✔ | NGINX ตรวจ · ไม่ส่งต่อให้ upstream |
| `Content-Type` | `application/json` | ✔ | — |
| `X-Item-Id` | `items.id` เป็นสตริง | Dispatcher ส่งเสมอ | trace · mock ใช้สำรองถ้าไม่มี `X-Attempt` |
| `X-Attempt` | `1` · `2` · `3` | Dispatcher ส่งเสมอ | mock ใช้ตัดสิน `fail2` · upstream GPU ไม่สนใจ |

```json
{
  "item_id": "1234",
  "filename": "p6_nh0_nm1_nv3_a.jpg",
  "mime": "image/jpeg",
  "image_b64": "<base64 ของไฟล์ต้นฉบับ>"
}
```

| ช่อง | ชนิด | กติกา |
|---|---|---|
| `item_id` | string | ไม่บังคับสำหรับ eval/loadgen (ใช้ `id` ของ manifest) |
| `filename` | string | ชื่อไฟล์ตามที่ผู้ใช้อัปโหลด (basename) · mock อ่านค่าจากช่องนี้ · upstream GPU ไม่ใช้ |
| `mime` | string | `image/jpeg` หรือ `image/png` |
| `image_b64` | string | base64 มาตรฐาน (RFC 4648) ไม่มี prefix `data:` |

### 6.3 Response 200

```json
{
  "model": "trained",
  "raw": {
    "boxes": [
      {"cls": "Person", "conf": 0.9134, "xyxy": [12, 40, 118, 296]},
      {"cls": "NO-Mask", "conf": 0.4410, "xyxy": [60, 52, 90, 80]}
    ],
    "conf_threshold": 0.25,
    "imgsz": 640
  },
  "answer": {"P": 6, "NH": 0, "NM": 1, "NV": 3},
  "infer_ms": 21.7
}
```

| ช่อง | กติกา |
|---|---|
| `model` | `trained` · `baseline` (ตามไฟล์ weights ที่ server โหลด) · `mock` |
| `raw.boxes` | ทุกกรอบที่ `conf ≥ 0.10` · `cls` เป็นชื่อคลาสของ Dataset 10 คลาส · `conf` ทศนิยม 4 ตำแหน่ง · `xyxy` พิกเซลของภาพต้นฉบับ (ตาม schema กลางแทร็ก A) |
| `raw.conf_threshold` · `raw.imgsz` | ค่าเดียวที่ใช้ตลอด ตรงกับ `train-config.json` |
| `answer` | จำนวนกรอบที่ `conf ≥ conf_threshold` ของ `Person`→`P` · `NO-Hardhat`→`NH` · `NO-Mask`→`NM` · `NO-Safety Vest`→`NV` · จำนวนเต็ม 0–999 · **ไม่มีสถานะ** (กติกาคิดที่เว็บ) |
| Header จาก NGINX | `X-Request-Id`: 32 ตัวฐาน 16 (`$request_id`) · `X-Upstream`: `$upstream_addr` เช่น `127.0.0.1:8201` หรือหลายค่าคั่น `, ` เมื่อ NGINX ย้าย upstream |

Dispatcher **ตรวจ** `answer` ตาม schema (มีครบ 4 ช่อง จำนวนเต็ม 0–999) แล้วใช้คิดสถานะ · เก็บ `raw` ลง `items.raw` · เก็บ `X-Request-Id` / `X-Upstream` **ตามที่ได้รับ** ไม่สร้างเอง

### 6.4 Response ที่ไม่ใช่ 200 และการจัดการ

| HTTP | ผู้ตอบ | เมื่อ | body | Dispatcher |
|---|---|---|---|---|
| 401 | NGINX | ไม่มี/ผิด `Authorization` | `{"error":"unauthorized"}` | ล้มเหลว 1 ครั้ง (G5) · log เตือนว่า key ผิด |
| 413 | NGINX | body > 32 MB | หน้า NGINX | ล้มเหลว 1 ครั้ง (ไม่ควรเกิดเพราะ G2) |
| 422 | upstream | JSON ผิด · base64 ผิด · ถอดรหัสรูปไม่ได้ | `{"error":"bad_image","detail":"..."}` | ล้มเหลว 1 ครั้ง |
| 500 | upstream | ข้อผิดพลาดภายใน · mock `poison` / `fail2` | `{"error":"internal"}` | ล้มเหลว 1 ครั้ง |
| 503 | upstream | คิว micro-batch เต็ม | `{"error":"busy"}` | ล้มเหลว 1 ครั้ง |
| 502 · 504 | NGINX | เชื่อมต่อ upstream ไม่ได้ทุกตัว · upstream ตอบช้ากว่า 60 s | หน้า NGINX | ล้มเหลว 1 ครั้ง |
| `0` | ผู้เรียก | connect refused · DNS · timeout 60 s | — | ล้มเหลว 1 ครั้ง · `x_upstream`/`x_request_id` = `null` |

### 6.5 การอ่าน `X-Upstream` เพื่อ `/telemetry`

- แยก `X-Upstream` ด้วย `, ` และ ` : ` → รายการที่อยู่ที่ NGINX ลองตามลำดับ · ทุกที่อยู่ **ยกเว้นตัวสุดท้าย** = NGINX เชื่อมต่อไม่ได้ → `last_result='fail'`, `last_fail_at=now()`
- ที่อยู่ตัวสุดท้าย: ถ้า HTTP ∉ {502, 504} → นับเป็น "คำตอบจาก upstream นี้" (`response_count + 1`, `last_result='ok'`, `last_ok_at=now()`) · แม้เป็น 500 ของ `poison` ก็ถือว่า upstream ยังมีชีวิต · ถ้า 502/504 → `fail`
- รับเฉพาะค่าที่ตรง `^\d+\.\d+\.\d+\.\d+:\d+$` · เมื่อทุก upstream ถูกพักพร้อมกัน NGINX ตอบ 502 (`no live upstreams`) และ `$upstream_addr` เป็นชื่อกลุ่ม `sitegate_ai` ซึ่งต้องไม่กลายเป็น `upstream-row` · 401/413 ไม่มี `X-Upstream` จึงไม่นับ
- `data-state` = `down` เมื่อ `last_result = 'fail'` **หรือ** (`last_ok_at` เก่ากว่า 30 s **และ** มี upstream อื่นที่ `last_ok_at` ภายใน 30 s) · นอกนั้น `up`
- `data-upstream` = ที่อยู่ตามข้อความใน `X-Upstream` (โหมด GPU `127.0.0.1:8101`… · โหมดจำลองเป็น IP ใน network ของ compose เช่น `172.18.0.4:8101`) · แถวเกิดขึ้นเมื่อพบที่อยู่ครั้งแรกหลัง reset

### 6.6 พฤติกรรม `mock-ai-0` / `mock-ai-1` (contract เดียวกับข้อ 6.1–6.4)

ลำดับการตัดสินจาก `filename` (basename · เทียบ `poison`/`fail2` แบบไม่สนตัวพิมพ์):

| ลำดับ | เงื่อนไข | ตอบ |
|---|---|---|
| 0 | ทุกคำขอ | รอ `MOCK_DELAY_MS` ms ก่อนตอบ |
| 1 | ชื่อมี `poison` | `500 {"error":"internal","detail":"poison"}` ทุกครั้ง |
| 2 | ชื่อมี `fail2` และ `X-Attempt ≤ 2` | `500` (ถ้าไม่มี `X-Attempt` ใช้ตัวนับใน memory ต่อ `X-Item-Id`) |
| 3 | ชื่อขึ้นต้นด้วย regex `^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(?=[_.]\|$)` | `answer` จากตัวเลข เช่น `p6_nh0_nm1_nv3_a.jpg` → `{"P":6,"NH":0,"NM":1,"NV":3}` |
| 4 | ชื่อแบบอื่น เช่น `gate.jpg` | ค่าตั้งต้น `p3_nh0_nm0_nv0` → `{"P":3,"NH":0,"NM":0,"NV":0}` (TC-MOCK-1 → `OK`) |

`raw` ของ mock สร้างกรอบปลอมให้สอดคล้องกับ `answer` (`Person` × P · `NO-Hardhat` × NH · … `conf = 0.9000`) · `conf_threshold = 0.25` · `imgsz = 640` · `model = "mock"` · mock ไม่ตรวจ key (NGINX ตรวจแล้ว)

### 6.7 Config NGINX

**โหมด GPU** (`hw/app/ai/serve/nginx.conf` → คัดลอกเป็น `results/serving/nginx.conf` · ไฟล์ key ไม่ commit):

```nginx
# http context
map_hash_bucket_size 256;                  # key ยาวเกินค่าเริ่มต้น (64) ทำให้ NGINX ไม่ start
map $http_authorization $sg_auth_ok {
    default 0;
    include /etc/nginx/sitegate_key.map;   # 1 บรรทัด: "Bearer <AI_API_KEY>" 1;   (ไฟล์นี้ไม่ commit)
}
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-40a-jfk4by';

upstream sitegate_ai {
    least_conn;
    server 127.0.0.1:8101 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8102 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8103 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8104 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8201 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8202 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8203 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8204 max_fails=1 fail_timeout=10s;
    keepalive 64;
}

server {
    listen 8080;
    access_log /root/hw/results/serving/nginx_access.log hw;
    error_log  /root/hw/results/serving/nginx_error.log warn;
    client_max_body_size 32m;
    client_body_buffer_size 8m;                     # base64 ใหญ่กว่า 16k ไม่ต้องเขียนไฟล์ชั่วคราว (ช้า + warn ท่วม nginx_error.log)
    default_type application/json;
    add_header X-Request-Id $request_id always;     # ประกาศใน server เท่านั้น (location ไม่มี add_header จึงสืบทอด)
    add_header X-Upstream   $upstream_addr always;

    location /v1/ {
        if ($sg_auth_ok = 0) { return 401 '{"error":"unauthorized"}'; }
        proxy_pass http://sitegate_ai;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Authorization "";
        proxy_set_header X-Request-Id $request_id;
        proxy_next_upstream error timeout non_idempotent;   # ไม่ใส่ http_500 เพื่อให้ G5 นับถูก
        proxy_connect_timeout 2s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

- `nginx_c1.conf` = upstream เดียว `127.0.0.1:8101` (process เดียว `MAX_BATCH=1`) · `nginx_c2.conf` = `127.0.0.1:8101` (เปิด micro-batching) · ทั้งสองไฟล์ใช้ `log_format`/ล็อกไฟล์เดียวกันต่อเนื่อง ห้ามหมุนไฟล์
- `map` ของ NGINX เทียบข้อความแบบไม่สนตัวพิมพ์ → สร้าง key เป็นฐาน 16 ตัวเล็ก ≥ 32 ไบต์ (`openssl rand -hex 32`) เพื่อไม่เสียความแข็งแรงของ key
- ก่อน commit ตรวจว่าไม่มี key: `grep -R "Bearer " results/serving/*.conf` ต้องไม่พบค่าจริง (มีแค่ไฟล์ include)

**โหมดจำลอง** (`hw/app/nginx/mock.conf.template` · image ทางการรัน envsubst เฉพาะตัวแปรที่มีใน env จึงแทน `${AI_API_KEY}` แต่ไม่แตะ `$request_id` ฯลฯ):

```nginx
map_hash_bucket_size 256;
map $http_authorization $sg_auth_ok { default 0; "Bearer ${AI_API_KEY}" 1; }
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-40a-jfk4by';
upstream sitegate_ai {
    least_conn;
    server mock-ai-0:8101 max_fails=1 fail_timeout=10s;
    server mock-ai-1:8201 max_fails=1 fail_timeout=10s;
}
server {
    listen 8080;
    access_log /var/log/hw/nginx_access.log hw;    # → hw/app/logs/nginx_access.log
    error_log  /var/log/hw/nginx_error.log warn;
    # ที่เหลือเหมือนโหมด GPU ทุกบรรทัด (client_max_body_size · client_body_buffer_size · add_header · location /v1/)
}
```

**Failover โหมดจำลอง (V16):** `docker compose stop mock-ai-1` → คำขอที่ least_conn เลือก `mock-ai-1` เชื่อมต่อไม่ได้ภายใน `proxy_connect_timeout 2s` → NGINX ส่งต่อ `mock-ai-0` ในคำขอเดียวกัน (Dispatcher ได้ 200 · `X-Upstream` มี 2 ที่อยู่) · `max_fails=1` ทำให้ `mock-ai-1` ถูกพัก 10 s → 20 รูปได้สถานะสุดท้ายไม่ใช่ `ERROR` ครบ · ถ้าเกิด 502 ชั่วคราว G5 ยังลองซ้ำได้อีก 2 ครั้ง

---

## 7. API ภายในของเว็บ

ทุก API ตรวจ session จาก cookie `sg_session` ฝั่งเซิร์ฟเวอร์ · ไม่ล็อกอิน → 401 · ผิดบทบาท → 403 · body ผิดพลาดรูปแบบ `{"error":{"code":"...","message":"ข้อความภาษาไทย"}}`

| API | บทบาท | Request | Response |
|---|---|---|---|
| `GET /api/health` | ทุกคน | — | `200 {"status":"ok"}` (เมื่อ `SELECT 1` สำเร็จ) · DB ล่ม → 503 |
| `POST /api/auth/login` | ทุกคน | `{"username","password"}` | 200 + `Set-Cookie: sg_session` (httpOnly · SameSite=Lax · 12 ชม.) + `{"role","unit","home"}` · ผิด → 401 `LOGIN_FAILED` |
| `POST /api/auth/logout` | ล็อกอิน | — | 204 ลบ session |
| `POST /api/batches` | staff | `multipart/form-data`: `files` (หลายไฟล์) · `urgent` | 201 `{"batch_id","n","urgent","items":[{"id","filename"}]}` · 400 G1/G2/G3 · 429 G6 + `Retry-After` (หัวข้อ 5.2, 5.5) |
| `GET /api/items` | staff (หน่วยตัวเอง) · reviewer (ทั้งหมด) | — | `{"items":[...]}` เรียง `id DESC` ไม่แบ่งหน้า · ช่องเดียวกับแอตทริบิวต์ของ `result-row` + `overrides[]` |
| `POST /api/items/{id}/override` | reviewer | `{"status":"OK\|WARN\|ALERT\|INVALID","reason":"..."}` | 200 รายการล่าสุด · 400 `G8_REASON_SHORT` / `G8_BAD_STATUS` · 403 · 404 · 409 `NOT_FINAL` (ยัง `QUEUED`/`PROCESSING`) |
| `GET /api/report?date=YYYY-MM-DD` | reviewer | ไม่ใส่ date = วันนี้ Asia/Bangkok | `{"date","rows":[{"unit","total","ok","warn","alert","invalid","error","ok_rate","alert_flag"}]}` 2 แถว U1 · U2 เสมอ |
| `GET /api/report/csv?date=YYYY-MM-DD` | reviewer | — | `text/csv; charset=utf-8` · `Content-Disposition: attachment; filename="sitegate-report-YYYY-MM-DD.csv"` |
| `GET /api/telemetry` | admin | — | `{"pending_normal","pending_urgent","paused","last_seq","upstreams":[{"addr","state","count","last_ok_at","last_fail_at"}]}` |
| `POST /api/test/reset` | `X-Test-Key` | — | 200 `{"ok":true}` (หัวข้อ 5.6) |
| `POST /api/test/dispatcher` | `X-Test-Key` | `{"paused":true\|false}` | 200 `{"paused":...}` |

API ทดสอบ: `ENABLE_TEST_API != 1` หรือ `AI_MODE=gpu` → 404 (โหมด gpu ปิดเสมอ แม้ตั้ง `ENABLE_TEST_API=1`) · header `X-Test-Key` ไม่ตรง `TEST_KEY` → 403 · ไม่ต้องล็อกอิน

การส่งไฟล์ใหญ่: ใช้ Route Handler (`request.formData()`) ไม่ใช้ Server Action (มีเพดาน body 1 MB) · ตรวจจำนวนไฟล์ก่อนอ่านไบต์ · รวมสูงสุด 30 × 5 MB

---

## 8. กติกาที่คิดในเว็บ (R1–R4 · G7 · G8 · G9–G11 · G12)

ทุกฟังก์ชันอยู่ใน `hw/app/web/lib/rules.js` เป็น pure function มี unit test ทุกค่าขอบ · `BUG_MODE=1` เปลี่ยนพฤติกรรมผ่าน `bugOn('<rule>')` ภายในไฟล์นี้ไฟล์เดียว (กติกาที่เลือกเขียนไว้ใน `BUGS-SECRET.md` เท่านั้น)

### 8.1 สถานะจาก `answer` (R1–R4 + G7)

```ts
const RANK = { OK: 0, WARN: 1, ALERT: 2, INVALID: 3 } as const;
export function statusOf({ P, NH, NM, NV }: Answer): Status {
  if (P === 0 || P >= 16) return 'INVALID';                    // R4 สูงสุดตาม G7
  let s: Status = 'OK';
  const up = (x: Status) => { if (RANK[x] > RANK[s]) s = x; };
  if (NV >= 1) up(NV * 100 <= 50 * P ? 'WARN' : 'ALERT');      // R3 จำนวนเต็ม
  if (NM === 1) up('WARN');                                     // R2
  if (NM >= 2) up('ALERT');                                     // R2
  if (NH >= 1) up('ALERT');                                     // R1
  return s;
}
```

ค่าขอบตรงตาราง BR-R1..R4 ใน REQUIREMENTS (เช่น `p4_nh0_nm0_nv2` → `WARN` · `p4_nh0_nm0_nv3` → `ALERT` · `p16_nh1_nm0_nv0` → `INVALID` · `p5_nh0_nm1_nv3` → `ALERT`)

### 8.2 G8 การแก้ผล

- ตรวจ: บทบาท `reviewer` · `status ∈ {OK, WARN, ALERT, INVALID}` · `[...reason.trim()].length ≥ 10` (นับ code point · สระ/วรรณยุกต์ไทยนับตัวละ 1) · รายการมีสถานะสุดท้ายแล้ว
- ค่าขอบ: 9 → 400 · 10 → 200 · 11 → 200 · `"ผ่าน"` → 400 · `"  123456789  "` → 400
- บันทึก: `overrides(old_status = สถานะปัจจุบัน, new_status, reason (เก็บแบบ trim), user_id, created_at)` · `items.status = new_status` · `items.original_status` ไม่แตะ
- UI แสดงประวัติใต้แถว (`data-testid="override-history"`): "เดิม WARN → OK โดย reviewer1 เมื่อ 2026-12-23 09:15 (เวลาไทย) เหตุผล …"

### 8.3 G9 · G10 · G11 รายงานรายวัน

```sql
-- $1 = 'YYYY-MM-DD' (วันไทย) → ช่วงเวลา UTC [เที่ยงคืนไทย, เที่ยงคืนไทยวันถัดไป)
SELECT u.unit,
  count(i.*) FILTER (WHERE i.status IN ('OK','WARN','ALERT','INVALID','ERROR')) AS total,
  count(i.*) FILTER (WHERE i.status = 'OK')      AS ok,
  count(i.*) FILTER (WHERE i.status = 'WARN')    AS warn,
  count(i.*) FILTER (WHERE i.status = 'ALERT')   AS alert,
  count(i.*) FILTER (WHERE i.status = 'INVALID') AS invalid,
  count(i.*) FILTER (WHERE i.status = 'ERROR')   AS error
FROM (VALUES ('U1'),('U2')) AS u(unit)
LEFT JOIN items i ON i.unit = u.unit
  AND i.received_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Bangkok')
  AND i.received_at <  (($1::date + 1)::timestamp AT TIME ZONE 'Asia/Bangkok')
GROUP BY u.unit ORDER BY u.unit;
```

- `D = ok + warn + alert` · `D = 0` → `ok_rate = "NA"`, `data-alert="none"` · มิฉะนั้น `rate_x10 = (ok × 2000 + D) div (2 × D)` (ปัดครึ่งขึ้นแบบจำนวนเต็ม) · แสดง `${rate_x10 div 10}.${rate_x10 mod 10}`
- G10: `rate_x10 < 900` → `red` · ค่าขอบ 62/69 → `89.9` red · 9/10 → `90.0` none · 82/91 → `90.1` none · 71/80 → `88.8`
- ใช้ `items.status` ปัจจุบัน (หลังแก้ผล) · ไม่นับ INVALID/ERROR ในตัวหาร แต่นับใน `total`
- G11 CSV: บรรทัดแรก `date,unit,total,ok,warn,alert,invalid,error,ok_rate` แล้ว 2 แถว (U1, U2) ค่ามาจาก query เดียวกับ `report-row` · ขึ้นบรรทัดด้วย `\n` · ไม่มี BOM · เช่น `2026-12-23,U1,17,9,1,0,5,2,90.0`

### 8.4 G12 สิทธิ์ (บังคับในทุกหน้าและทุก handler ฝั่งเซิร์ฟเวอร์)

| เส้นทาง | staff | reviewer | admin | ไม่ล็อกอิน |
|---|---|---|---|---|
| `/submit` · `POST /api/batches` | ✔ (unit จาก session) | redirect `/login` · API 403 | redirect `/login` · API 403 | redirect `/login` · API 401 |
| `/results` · `GET /api/items` | ✔ เฉพาะ `unit` ตัวเอง (`WHERE unit = $session.unit`) | ✔ ทั้งหมด | redirect / 403 | redirect / 401 |
| `override-open` · `POST /api/items/{id}/override` | ไม่ render ปุ่ม · API 403 | ✔ | 403 | 401 |
| `/report` · `/api/report*` | redirect / 403 | ✔ | redirect / 403 | redirect / 401 |
| `/telemetry` · `/api/telemetry` | redirect / 403 | redirect / 403 | ✔ | redirect / 401 |

หน้าเว็บที่ผิดสิทธิ์ redirect ไป `/login?denied=<path>` (หน้า login แสดงข้อความว่าไม่มีสิทธิ์) · หลังล็อกอินพาไปหน้าแรกตามบทบาท: staff → `/submit` · reviewer → `/results` · admin → `/telemetry`

- หน้า `/login` แสดงฟอร์มเสมอ **ไม่ redirect ต่อแม้มี session อยู่** มิฉะนั้น `staff1` ที่เปิด `/telemetry` จะเด้งไป `/submit` แทนที่จะค้างที่ `/login` ตามข้อกำหนด (V14)
- ตรวจ session และบทบาทด้วยฟังก์ชันเดียว `requireRole()` ที่ query DB เรียกใน Server Component ของทุกหน้าและใน Route Handler ทุกตัว · **ไม่ใช้ `middleware.ts` กับ `/api/*`** เพราะ Next.js รุ่นใหม่พัก body ที่ผ่าน middleware ไว้ไม่เกิน 10 MB โดยปริยาย ชุด 30 รูปจะถูกตัด

---

## 9. ข้อกำหนดของเว็บเพื่อการตรวจ (5 ส่วน)

ส่วนนี้คัดจากข้อกำหนดกลางแล้วระบุว่าออกแบบรองรับอย่างไร · เว็บต้องทำตามทุกข้อ

### 9.1 ส่วนที่ 1 · การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

| ข้อกำหนด | การออกแบบ |
|---|---|
| หลังคำสั่งที่ 3 `GET http://127.0.0.1:3430/api/health` → 200 `{"status":"ok"}` ภายใน **600 s** โดยไม่แก้ไฟล์ใด | `.env.example` ใช้ได้ทันที · `web` รอ `db` healthy → migrate → seed → start · health ตรวจ `SELECT 1` · image build แบบ multi-stage (`npm ci` cache) |
| `.env.example` เป็นโหมดจำลอง: `AI_MODE=mock` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-40a-jfk4by` | ตามตารางหัวข้อ 1.2 (เพิ่ม `AI_BASE_URL` · `AI_API_KEY` ตัวอย่าง · `DATABASE_URL` · `DISPATCH_CONCURRENCY`) |
| service ชื่อ `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` | ตามหัวข้อ 1.3 (ไม่มี service อื่น · Dispatcher อยู่ใน `web`) |
| NGINX โหมดจำลองใช้ `least_conn` + Failover + รูปแบบล็อกกลาง เขียนที่ `hw/app/logs/nginx_access.log` | หัวข้อ 6.7 · mount `./logs:/var/log/hw` · `hw/app/logs/.gitkeep` |
| ชุด 30 รายการได้สถานะสุดท้ายครบภายใน 60 s | 4 worker × 200 ms ต่อรูป ≈ 1.5 s + poll 250 ms · หน้า `/results` รีเฟรชทุก 1 s |

### 9.2 ส่วนที่ 2 · บัญชีทดสอบ

รหัสผ่านทุกบัญชี `Hw-test-pass` (seed เฉพาะ `AI_MODE=mock` · โหมด gpu ใช้ `SEED_PASSWORD`) · เก็บเป็น bcrypt hash

| ชื่อผู้ใช้ | บทบาท (`users.role`) | หน่วยงาน (`users.unit`) | หน้าแรกหลังล็อกอิน |
|---|---|---|---|
| `staff1` | ผู้ส่งงาน `staff` (หัวหน้ากะไซต์ 1) | `U1` | `/submit` |
| `staff2` | ผู้ส่งงาน `staff` (หัวหน้ากะไซต์ 2) | `U2` | `/submit` |
| `reviewer1` | ผู้ตรวจทาน `reviewer` (ผู้จัดการความปลอดภัย) | ทุกหน่วยงาน (`NULL`) | `/results` |
| `admin1` | ผู้ดูแลระบบ `admin` (เจ้าหน้าที่ไอที) | — (`NULL`) | `/telemetry` |

### 9.3 ส่วนที่ 3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ

- `mock-ai-0` (`:8101`) และ `mock-ai-1` (`:8201`) ใช้ API contract เดียวกับฝั่ง GPU (หัวข้อ 6) · ผลมาจาก **ชื่อไฟล์** รูปแบบ `p<P>_nh<NH>_nm<NM>_nv<NV>` (มีข้อความต่อท้ายได้ เช่น `_a`) · ชื่อแบบอื่น = `p3_nh0_nm0_nv0` · ใช้เวลา `MOCK_DELAY_MS` ms ต่อรายการ (หัวข้อ 6.6)
- ชื่อมี `poison` → HTTP 500 ทุกครั้ง · มี `fail2` → HTTP 500 ใน 2 ครั้งแรกของรายการนั้น ครั้งที่ 3 ตอบปกติ (ตัดสินจาก `X-Attempt` ที่ Dispatcher ส่ง)
- API ทดสอบ (เปิดเมื่อ `ENABLE_TEST_API=1` · ต้องมี header `X-Test-Key: hw-test-key`)

| API | ผล | การออกแบบ |
|---|---|---|
| `POST /api/test/reset` | ล้างรายการ ผล และรายงานทั้งหมด คงบัญชีผู้ใช้ · ตั้ง Dispatcher เป็นทำงาน · ตั้งเลข `data-seq` กลับเป็น 0 | หัวข้อ 5.6 (ลบ items · blobs · attempts · overrides · batches · upstream_stats · `paused=false` · `last_seq=0` · `urgent_streak=0`) |
| `POST /api/test/dispatcher` body `{"paused": true}` หรือ `{"paused": false}` | หยุดหรือเปิด Dispatcher (ใช้ทดสอบ G4 และ G6) | `dispatcher_state.paused` (หัวข้อ 4.2) |

### 9.4 ส่วนที่ 4 · หน้าเว็บและ `data-testid`

| หน้า | เส้นทาง | `data-testid` ที่ต้องมี | หมายเหตุการออกแบบ |
|---|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` | `login-error` render เมื่อมีข้อผิดพลาดเท่านั้น |
| ส่งงาน | `/submit` | `submit-files` (`<input type="file" multiple accept=".jpg,.jpeg,.png">`) · `submit-urgent` (checkbox) · `submit-send` · `submit-error` | ข้อนี้เป็นรูป จึงใช้ `submit-files` (ไม่มี `submit-text`) · `accept` เป็นแค่คำแนะนำ ไม่กันไฟล์อื่น (server ตัดสิน) · สำเร็จแสดง `submit-ok` |
| ผล | `/results` | `result-row` (1 แถวต่อ 1 รายการ) · ในแถวมีปุ่ม `override-open` (เห็นเฉพาะ reviewer) | ทุกรายการที่มีสิทธิ์เห็นในหน้าเดียว ไม่แบ่งหน้า (≥ 300 แถว) · ใหม่อยู่บน (`id DESC`) · รีเฟรชทุก 1 s |
| แก้ผล | กล่องโต้ตอบ (`<dialog>`) | `override-status` (`<select>` OK/WARN/ALERT/INVALID) · `override-reason` · `override-submit` · `override-error` | ปิดกล่องเมื่อสำเร็จ · ผิด → แสดง `override-error` ไม่บันทึก |
| รายงานรายวัน | `/report` | `report-date` (`<input type="date">`) · `report-row` (1 แถวต่อ 1 หน่วยงาน) · `report-export-csv` | เปิดมาเป็นวันนี้ Asia/Bangkok · เปลี่ยนวัน → `/report?date=` · ปุ่ม CSV = ลิงก์ `/api/report/csv?date=<วันที่เลือก>` |
| สถานะระบบ | `/telemetry` | `telemetry-pending` (จำนวนรายการปกติที่ `QUEUED` + `PROCESSING`) · `upstream-row` (1 แถวต่อ 1 upstream) | รีเฟรชทุก 2 s · เพิ่มเติม: paused · last_seq |
| ทุกหน้า | — | `build-stamp` ท้ายหน้า แสดง `STUDENT_TAG` · `AI_MODE` · รหัส commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ (โหมด GPU แสดง instance id ของ Vast.ai ด้วย) | อยู่ใน root layout (รวม `/login`) · หน้า render แบบ dynamic |

| องค์ประกอบ | แอตทริบิวต์ที่ต้องมี | แหล่งข้อมูล |
|---|---|---|
| `result-row` | `data-item` (ชื่อไฟล์) · `data-unit` · `data-urgent` (`true`/`false`) · `data-status` · `data-original-status` · `data-seq` (เลขลำดับที่ Dispatcher หยิบครั้งแรก เริ่มที่ 1 เพิ่มทีละ 1 ทั้งระบบ · ว่างเมื่อยังไม่ถูกหยิบ) · `data-attempts` (0–3) · `data-upstream` · `data-request-id` | `items.filename` · `unit` · `urgent` · `status` · `original_status` (ว่างจนตัดสิน) · `seq` · `attempts` · `x_upstream` · `x_request_id` (ของ attempt ล่าสุด · ว่างถ้าไม่มี) · แสดง P/NH/NM/NV ในแถวด้วย |
| `report-row` | `data-unit` · `data-ok-rate` (เช่น `90.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` | query หัวข้อ 8.3 · แถว U1 และ U2 เสมอ (แม้ 0 รายการ) |
| `upstream-row` | `data-upstream` (ค่าเดียวกับ `X-Upstream`) · `data-state` (`up` หรือ `down`: `down` เมื่อคำขอล่าสุดที่ส่งไป upstream นี้ล้มเหลว หรือไม่มีคำตอบจาก upstream นี้ใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมี) · `data-count` (จำนวนคำตอบที่ได้จาก upstream นี้ตั้งแต่ reset) | `upstream_stats` (หัวข้อ 6.5) |

- หน้า `/results` แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว **ไม่แบ่งหน้า** (อย่างน้อย 300 แถว) รายการใหม่อยู่บน
- หน้า `/report` เปิดมาเป็นวันนี้ตามเวลา Asia/Bangkok · `total` = `OK` + `WARN` + `ALERT` + `INVALID` + `ERROR`
- คำขอที่ถูกปฏิเสธต้องแสดงข้อความใน `submit-error` หรือ `override-error` และ **ไม่บันทึกรายการใดในชุดนั้น** · การปฏิเสธตาม G6 ตอบ HTTP 429 พร้อม `Retry-After` ที่ API ส่งชุด (`POST /api/batches`)
- ผู้ใช้ที่ไม่มีสิทธิ์เข้าหน้าใด ถูกพากลับ `/login` (หน้า) หรือได้ 403 (API) · ไม่ล็อกอิน API ได้ 401

**รูปแบบ `build-stamp`** (footer ใน `app/layout.tsx` · ทุกหน้า):

```html
<footer data-testid="build-stamp"
        data-tag="hw-40a-jfk4by" data-ai-mode="mock" data-commit="a1b2c3d" data-utc="2026-12-23T10:15:30.123Z">
  hw-40a-jfk4by · AI_MODE=mock · commit a1b2c3d · 2026-12-23T10:15:30.123Z
</footer>
```

- `STUDENT_TAG` · `AI_MODE` จาก env · เวลา = `new Date().toISOString()` ตอน render ฝั่งเซิร์ฟเวอร์ (`export const dynamic = 'force-dynamic'`)
- commit แบบสั้น (7 ตัว) หาตามลำดับ: env `GIT_COMMIT` (ถ้าไม่ว่าง) → อ่าน `/repo-git/HEAD` → ไฟล์ ref หรือ `packed-refs` (mount `../../.git` แบบ read-only) → `unknown` · ไม่ต้องมี git ใน container
- โหมด GPU ต่อท้าย `· vast <VAST_INSTANCE_ID>` และ `data-instance`

### 9.5 ส่วนที่ 5 · สิ่งที่ชุดทดสอบของผู้สอนตรวจ (หมวด V · 22 คะแนน · K14) → ส่วนที่ออกแบบรองรับ

| รหัส | ทดสอบอะไร | กติกา | คะแนน | ออกแบบรองรับที่ |
|---|---|---|---|---|
| V1 | เปิดระบบได้ · `/api/health` · ล็อกอินครบ 4 บัญชี · รหัสผิดเข้าไม่ได้ · รายการปกติได้ `OK` | — | 1 | 9.1 · 9.2 · 7 (`login`) · 6.6 |
| V2–V5 | กติกาเฉพาะโจทย์ที่ค่าขอบ 3 จุด | R1 · R2 · R3 · R4 | ข้อละ 2 | 8.1 · 6.6 |
| V6 | รายการที่เข้าหลายเงื่อนไขได้สถานะตามลำดับ | G7 | 1 | 8.1 (`p16_nh1_nm0_nv0` → `INVALID`) |
| V7 | ขนาดชุด 30 และ 31 · ขนาดรายการพอดีขีดจำกัดและเกิน | G1 · G2 | 1 | 5.2 (5,242,880 รับ · 5,242,881 ปฏิเสธ) |
| V8 | ชุดด่วน 5 รับ · 6 ปฏิเสธ · `data-urgent` ถูก | G3 | 1 | 5.2 |
| V9 | หยุด Dispatcher → ปกติ 10 + ด่วน 5 + 5 → เปิด → `data-seq` ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 | G4 | 1 | 5.3 · 5.6 |
| V10 | `fail2` ได้ผลปกติ `data-attempts=3` · `poison` ได้ `ERROR` `data-attempts=3` · รายการอื่นในชุดได้ผลครบ | G5 | 1 | 5.4 · 6.6 |
| V11 | หยุด Dispatcher → ค้าง 200 รับ · รายการที่ 201 ได้ 429 + `Retry-After: 60` · ชุดด่วนยังรับ | G6 | 1 | 5.5 |
| V12 | แก้ผล: สิทธิ์ · เหตุผล 9 · 10 · 11 ตัวอักษร · สถานะเดิมยังอยู่ | G8 | 1 | 8.2 · `data-original-status` |
| V13 | อัตราปกติและสีแดงที่ค่าขอบ 3 จุด · ไม่นับ `INVALID` · เปลี่ยนตามการแก้ผล · CSV คอลัมน์ถูกและตรงกับ `report-row` | G9 · G10 · G11 | 2 | 8.3 |
| V14 | `staff2` ไม่เห็นรายการ `U1` · `admin1` ส่งงานและแก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ | G12 | 1 | 8.4 |
| V15 | ส่ง 30 รายการ → `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ และ `nginx_access.log` มี upstream 2 ที่อยู่ | — | 1 | D3 (4 worker พร้อมกัน + least_conn) · 6.5 · 6.7 |
| V16 | `docker compose stop mock-ai-1` → รอ 10 s → ส่ง 20 รายการ → สถานะสุดท้ายไม่ใช่ `ERROR` ครบ 20 | — | 1 | 6.7 (failover · `proxy_connect_timeout 2s`) · 5.4 (สำรองด้วย G5) |
| V17 | `BUG_MODE=1` แล้วชุดทดสอบของผู้สอนไม่ผ่านอย่างน้อย 3 กติกา (R1–R4 · G3–G6) | — | 1 | 8 (`bugOn()` ใน `rules.js` · รายละเอียดใน `BUGS-SECRET.md`) |

---

## 10. ความปลอดภัย

| เรื่อง | การออกแบบ |
|---|---|
| API key ของ AI | อ่านจาก `.env` (gitignore) · `.env.example` มีค่าตัวอย่าง `mock-key-not-secret` เท่านั้น · NGINX โหมด GPU อ่านจาก `/etc/nginx/sitegate_key.map` ที่ไม่ commit · NGINX ไม่ส่ง `Authorization` ต่อให้ upstream · ไม่เขียน key ลงล็อก (log_format ไม่มี header) |
| พอร์ต | เครื่องเช่าเปิดเฉพาะ 8080 · upstream bind `127.0.0.1` · `db` ไม่ publish พอร์ต · `nginx` โหมดจำลอง publish เฉพาะ `127.0.0.1` |
| รหัสผ่าน / session | bcrypt (cost 10) · token สุ่ม 32 ไบต์ เก็บ sha256 ใน `sessions` · cookie `httpOnly` `SameSite=Lax` · logout ลบแถว |
| สิทธิ์ | ตรวจที่เซิร์ฟเวอร์ทุก handler (ไม่พึ่งการซ่อนปุ่ม) · staff กรอง `unit` ใน SQL |
| อินพุต | ตรวจจำนวน/ชนิด/ขนาดไฟล์ก่อนบันทึก · `filename` แสดงผลผ่าน React (escape อัตโนมัติ) · SQL ใช้ parameter ทุกที่ |
| API ทดสอบ | ปิดเมื่อ `ENABLE_TEST_API != 1` หรือ `AI_MODE=gpu` · ต้องมี `X-Test-Key` |
| ชุดวัดผลลับ | ไม่ส่งออกนอกเครื่องเช่า · eval/loadgen ยิงที่ `127.0.0.1:8080` เท่านั้น |

---

## 11. ตาราง Requirement → Design

| Requirement | ส่วนที่ออกแบบ |
|---|---|
| FR-01 · FR-16 · BR-G12 | 7 (`/api/auth/*`) · 8.4 · 9.2 |
| FR-02 · FR-03 · FR-04 · BR-G1 · BR-G2 · BR-G3 | 5.2 · 7 (`POST /api/batches`) · 9.4 (`/submit`) |
| FR-05 · BR-G6 · NFR-08 | 2.1 · 5.1 · 5.5 |
| FR-06 · BR-G4 | 5.3 · 4.2 |
| FR-07 · FR-08 · BR-G5 | 5.4 · 6.2–6.4 |
| FR-09 · BR-R1..R4 · BR-G7 | 8.1 · 4.1 |
| FR-10 | 9.4 (`result-row`) · 7 (`GET /api/items`) |
| FR-11 · FR-12 · BR-G8 · NFR-09 | 8.2 · 3 (ส่วนแก้ผล) · 2 (`overrides`) |
| FR-13 · FR-14 · BR-G9 · BR-G10 · BR-G11 | 8.3 · 9.4 (`report-row`) |
| FR-15 · NFR-12 | 6.5 · 9.4 (`upstream-row`) · 6.7 (ล็อก) |
| FR-17 | 6.6 · 9.3 |
| FR-18 | 5.6 · 9.3 |
| FR-19 | 9.1 · 9.4 (`build-stamp`) |
| FR-20 | 8 (`bugOn`) · 9.5 V17 |
| FR-21 · NFR-01 · NFR-02 · NFR-05 | 1 · 6.1 · 6.7 |
| NFR-03 · NFR-04 · NFR-11 | 6.3 (`raw` · `answer` · `conf_threshold` · `model`) · 1.1 (eval) |
| NFR-06 | 10 · 6.7 |
| NFR-07 | 1.3 · 9.1 · D3 |
| NFR-10 | 8.1 · 8.3 · D8 |

---

## 12. สมมติฐานและข้อที่ต้องตรวจตอน Build

1. **ตรวจชนิดไฟล์ด้วยนามสกุล** (`.jpg` `.jpeg` `.png` ไม่สนตัวพิมพ์) ไม่บังคับ magic bytes เพราะชุดทดสอบอาจใช้ไฟล์สังเคราะห์ · ไฟล์ที่ถอดรหัสไม่ได้ในโหมด GPU จะได้ 422 → ลองครบ 3 → `ERROR` · ไฟล์ 0 ไบต์ปฏิเสธเป็น G2
2. `urgent_streak` นับรายการด่วนที่ได้ `seq` ใหม่ติดกันทั้งหมด (ไม่ว่าจะมีปกติรอหรือไม่ · ไม่นับการหยิบซ้ำหลังคืนคิว) · ให้ผลตรงกับค่าขอบ G4 และสถานการณ์ V9
3. ความหมาย "ล้มเหลว" ของ `upstream-row` = NGINX เชื่อมต่อ upstream นั้นไม่ได้ หรือได้ 502/504 · HTTP 500 จาก `poison` ถือว่า upstream ยังตอบ (หัวข้อ 6.5)
4. `data-upstream` / `data-request-id` เป็นค่าของ attempt ล่าสุด (รายการ `ERROR` ที่ไม่ได้ header เลยจะว่าง)
5. รายการ `QUEUED`/`PROCESSING` แก้ผลไม่ได้ (409) · `ERROR` แก้ได้ (การตีความข้อ 4 ของ REQUIREMENTS)
6. วันของรายการ = `items.received_at` (เวลาที่ชุดถูกรับ) แปลงเป็นวันที่ Asia/Bangkok ใน SQL
7. ต้องลองจริงตอน Build: (ก) `docker compose stop mock-ai-1` แล้ว NGINX ย้าย upstream ภายใน 2 s จริง · (ข) image `nginx` แทน `${AI_API_KEY}` แต่ไม่แตะตัวแปร NGINX · (ค) `../../.git` mount ได้ใน GitHub Actions · (ง) ชุด 30 รูปรวม 150 MB ผ่าน `request.formData()` ได้ครบทุกไบต์ · (จ) ปิด mock ทั้ง 2 ตัวแล้ว `/telemetry` ไม่มีแถวชื่อ `sitegate_ai` · (ฉ) kill Dispatcher ระหว่างส่ง `poison` แล้ว `data-attempts` ไม่เกิน 3
