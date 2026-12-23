# RUNBOOK · งานบนเครื่องที่เช่า (ระยะ M และ C)

ป้ายเครื่อง `hw-40a-jfk4by` · โจทย์ 7 SiteGate · แทร็ก A · เช่าต่อเนื่องครั้งเดียว ลบเครื่องเมื่อจบข้อ 6

> ห้ามเขียน `AI_API_KEY` · `GH_EVIDENCE_TOKEN` · `ROBOFLOW_API_KEY` · nonce เต็มลงไฟล์ใน repository ให้ `export` ใน shell เท่านั้น

## 1. ก่อนเช่า

- [ ] ถามผู้สอนว่ายังรับงานหรือไม่ (กำหนดส่ง 20 ธ.ค. 2569 18:00 น. และไม่รับงานที่ช้าเกิน 3 วัน)
- [ ] มี `recorder.py` ที่ sha256 ตรงกับประกาศ · `hidden_eval/` ของข้อ 7 (82 ภาพ) · branch `evidence-live` ที่ push แล้ว 1 ครั้ง
- [ ] เครื่อง: GPU รุ่นเดียวกัน 2 ใบ VRAM ใบละ ≥ 24 GB · image `pytorch/pytorch:<รุ่น>-cuda12.x-cudnn9-runtime` · เปิดพอร์ต 8080 · label `hw-40a-jfk4by`

## 2. เปิดเครื่อง (recorder ต้องเป็นงานแรก)

จากเครื่องเรา: `scp` โฟลเดอร์ `hw/app/ai` ไปที่ `~/hw/app/ai` · `hidden_eval/` ไปที่ `~/hw/hidden_eval` · `recorder.py` ไปที่ `~/`

บนเครื่องที่เช่า (ใช้ `tmux` เพื่อไม่ให้งานหยุดเมื่อ SSH หลุด)

```bash
export NONCE=<nonce 12 ตัว> GH_EVIDENCE_TOKEN=<token> ROBOFLOW_API_KEY=<key>
export AI_API_KEY=$(openssl rand -hex 32)      # จดไว้ใส่ .env ของเครื่องเรา · เปิด shell ใหม่ต้องใช้ค่าเดิม
git clone --branch evidence-live --single-branch \
  "https://x-access-token:${GH_EVIDENCE_TOKEN}@github.com/<owner>/cwn-id40-track-a.git" ~/evidence
mkdir -p ~/hw/results && echo setup > ~/hw/PHASE
nohup python3 ~/recorder.py --nonce "$NONCE" --examinee 40a \
  --repo ~/evidence --watch ~/hw/results --phase-file ~/hw/PHASE > ~/recorder.log 2>&1 &
```

วาง `vast_instance_start.json` (ลบ `extra_env` · `jupyter_token` · `onstart` · `ssh_key` แล้ว) ที่ `~/evidence/evidence/live/`

## 3. เทรนและวัดคุณภาพ

เปิดตัวจับภาพ timelapse บนเครื่องเราก่อน แล้วรัน

```bash
cd ~/hw/app/ai && ./run_all_remote.sh model
```

| ขั้น | `phase` | ได้ไฟล์ |
|---|---|---|
| `install` · `data` | `setup` | `train/split.json` · `DATA-CARD.md` · `data.yaml` |
| `train` | `train` (≤ 60 นาที) | `train/weights/` · `train-log.csv` · `val-log.csv` · `train-config.json` · `model-card.json` · `curves.png` |
| `eval` | `eval` | `train/val_predictions.jsonl` · `quality/baseline_predictions.jsonl` · `quality/predictions.jsonl` |
| `serve` | `serve` | เปิดแบบที่ 3 ค้างไว้รอเว็บ |

## 4. ขั้น C1 · ต่อเว็บบนเครื่องเรา

ตั้งใน `hw/app/.env` (ห้าม commit) แล้ว `docker compose up -d --build`

```
AI_MODE=gpu
AI_BASE_URL=http://<ip เครื่องเช่า>:<พอร์ตที่ Vast map ให้ 8080>
AI_API_KEY=<ค่าเดียวกับบนเครื่องเช่า>
ENABLE_TEST_API=0
SEED_PASSWORD=<รหัสผ่านที่ตั้งเอง>
VAST_INSTANCE_ID=<instance id>
```

ส่ง 10 รายการแรกของ `ORDER` ผ่านเว็บ · อัด `gpu-e2e.gif` · จด `request_id` · `x_upstream` · สถานะ ลง `results/deploy/E2E.md`

## 5. วัด Serving และ Failover

เปิดหน้า `/telemetry` เตรียมอัด `gpu-load.gif` (ช่วง c3) และ `gpu-failover.gif` (วินาทีที่ 25–45) แล้วรัน

```bash
./run_all_remote.sh bench
```

- `load`: c1 → c2 → c3 ขั้นละ 70 วินาที หยุดเมื่อไม่ผ่าน SLO 2 ขั้นติดกัน · รวมไม่เกิน 42 นาที
- `/telemetry` นับเฉพาะงานที่ส่งผ่านเว็บ ไม่เห็นโหลดของ `loadgen` จึงต้องส่งชุดภาพผ่านเว็บไปด้วยขณะอัด GIF ทั้ง 2 ไฟล์
- `failover`: ผู้ใช้ ⌊ความจุ c3 × 0.5⌋ คน 90 วินาที · หยุดกลุ่ม GPU 1 ที่วินาทีที่ 30 · เปิดกลับเองหลังครบเวลา
- `check`: `request_id` ใน `loadgen_raw.jsonl` ต้องพบใน `nginx_access.log` แบบ 1:1

ค่าที่ต้องรายงานใน `SERVING.md`

| แบบ | process | `MAX_BATCH` | รอรวม batch | NGINX |
|---|---|---|---|---|
| c1 | 1 บน GPU 0 | 1 | — | `nginx_c1.conf` |
| c2 | 1 บน GPU 0 | 32 | 5 ms | `nginx_c2.conf` |
| c3 | 4 ต่อ GPU × 2 | 32 | 5 ms | `nginx.conf` · `least_conn` · `max_fails=1` · `fail_timeout=5s` |

`fail_timeout` ตั้ง 5 วินาที (บทเรียนใช้ 10) เพื่อให้ NGINX ลองกลุ่ม GPU 1 ซ้ำและบันทึกว่าเชื่อมต่อไม่ได้ ภายใน 10 วินาทีหลังหยุดตามที่ K11 ตรวจ

## 6. ปิดงาน

1. รวมภาพเป็น `train.mp4` · `eval.mp4` ก่อน แล้ว `echo teardown > ~/hw/PHASE`
2. วาง `vast_instance_end.json` · คัดลอก `~/hw/results/` กลับเครื่องเรา **ห้ามแก้ไฟล์**
3. `kill <pid ของ recorder>` (ไม่ใช้ `-9`) รอ `final_push=ok` ใน `~/recorder.log` แล้วดู commit สุดท้ายบน GitHub
4. ลบเครื่อง → `instances_empty.txt` → `vast_backcheck.mp4` ภายใน 60 นาที → `vast_billing.csv` หลัง 1–24 ชั่วโมง → ลบ token
5. ไฟล์ล็อกที่เกิน 50 MB บีบเป็น `.gz` ก่อน commit · `weights/` ไม่ commit แต่แนบใน Release

## 7. เมื่อมีปัญหา

| อาการ | ทำอย่างไร |
|---|---|
| `process ของพอร์ต … ตาย` | อ่าน `~/hw/run/serve_<พอร์ต>.log` · ถ้า CUDA out of memory ให้ดู `nvidia-smi` ว่ามี process ค้างจากการเทรนหรือไม่ |
| ขั้นหนึ่งล้มกลางทาง | แก้แล้วรันต่อจากขั้นนั้น เช่น `./run_all_remote.sh eval` · ไฟล์ predictions ที่มีผลของโมเดลนั้นแล้วจะไม่ถูกส่งซ้ำ |
| `loadgen` ล้มกลางขั้น | เปิดแบบนั้นด้วย `serve/launch_2gpu.sh start <c1\|c2\|c3> trained` แล้วรัน `loadgen/run_loadgen.py --config <แบบ> --again` · ผลเดิมยังอยู่และขั้นที่ซ้ำบันทึกเป็น `run` 2 · **ห้ามลบบรรทัดใน `loadgen_raw.jsonl`** · ผู้ตรวจใช้รอบแรก จึงต้องเขียนเหตุการณ์นี้ใน `SERVING.md` |
| เว็บได้ 401 | `AI_API_KEY` 2 เครื่องไม่ตรงกัน |
| ล็อก NGINX มีบรรทัดที่ upstream เป็น `-` | เป็นคนนอกสแกนพอร์ต 8080 (401 หรือ 404) · **ห้ามลบ** |
| ดูสถานะทุก process | `serve/launch_2gpu.sh status` (มี `mean_batch` ใช้อธิบายคอขวดได้) |
