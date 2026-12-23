# E2E · ขั้น C1 (เว็บบนเครื่องเรา → NGINX → โมเดลบน GPU)

- เว็บ: `hw/app/web` (Next.js + PostgreSQL ที่ agent-team เขียน) ต่อ Docker บนเครื่องผู้สอบ `AI_MODE=gpu` · `AI_BASE_URL=http://host.docker.internal:18080` ผ่าน SSH tunnel `-L 18080:127.0.0.1:8080` ไป NGINX ของเครื่องเช่า (instance `67519660`)
- build-stamp ที่เห็นในหน้าเว็บ: `hw-40a-jfk4by · AI_MODE=gpu · commit 7ec9ada · vast 67519660`
- ส่ง 10 รายการแรกของ `ORDER` ผ่านเว็บด้วย Playwright (`capture_gpu_scenes.mjs e2e`) → `gpu-e2e.gif` (`evidence/gif/`)
- ทำ 2 รอบ: **รอบแรก** build-stamp แสดง commit `da01500` ซึ่งเป็น commit ของ branch `evidence-live` (ผมสร้าง `main` ผิดจนแชร์ประวัติกับ `evidence-live`) จึงสร้าง `main` ใหม่เป็น orphan แล้วรีสตาร์ตเว็บ และ **ทิ้ง GIF รอบแรก** · **รอบที่สอง** (commit `7ec9ada`) คือ GIF ที่ส่ง · ทั้งสองรอบผ่านเครื่อง GPU จริง รายการ request ของทั้งสองรอบอยู่ใน `nginx_access.log.gz`

`evidence/gif/gpu-e2e.request_ids.txt` มี 20 บรรทัด (รอบแรก = บรรทัด 1–10 · รอบที่สอง = บรรทัด 11–20 ซึ่งคือ GIF ที่ส่ง) ทุกค่าพบใน `results/serving/nginx_access.log.gz` ครบ 20/20 สถานะ 200 ทุกรายการ

| # (บรรทัดในไฟล์) | request_id | upstream | สถานะ |
|--:|---|---|---:|
| 11 | `f1b4d999f10320330f4eaf8106229942` | 127.0.0.1:8101 | 200 |
| 12 | `6ac286b0210ffc1e316a2f18d4ab41e9` | 127.0.0.1:8202 | 200 |
| 13 | `b2cfc65c75b64b8d707848021e81e9db` | 127.0.0.1:8103 | 200 |
| 14 | `fcafa24e8b583e421b09381874779eb3` | 127.0.0.1:8204 | 200 |
| 15 | `dbc4295fc440c29dd3e96817443d4a75` | 127.0.0.1:8203 | 200 |
| 16 | `a2c6ec0a19f285635c9e643cc203eb9f` | 127.0.0.1:8202 | 200 |
| 17 | `cdb2a7f400b7ff3d0a77b2e08d5b3c97` | 127.0.0.1:8103 | 200 |
| 18 | `cb90a711e8fa13c530d544063e8bed21` | 127.0.0.1:8201 | 200 |
| 19 | `670ee1890d9f65f6499d81de1e3793f4` | 127.0.0.1:8104 | 200 |
| 20 | `f7a72a5419d88d8ff30a2f45c1d20e6c` | 127.0.0.1:8102 | 200 |

ข้อจำกัด: ผมไม่ได้ตรวจตัวต่อตัวว่าภาพ GIF แสดง request_id เดียวกับตารางนี้ (ตรวจแค่ว่า id ในไฟล์ทั้งหมดอยู่ใน log) · การจับคู่ภาพ→id ของ 10 รายการในแต่ละรอบพึ่งพาลำดับที่สคริปต์เก็บ
