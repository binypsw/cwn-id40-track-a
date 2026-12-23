# REPORT · trackA

**run:** `trackA-20261223-172450` · `/workspace/.agent-team/trackA-20261223-172450` · โจทย์: SiteGate (ข้อ 7 แทร็ก A) ระบบตรวจ PPE จากภาพไซต์ก่อสร้าง: เว็บ Next.js+Postgres Outbox+Dispatcher ต่อ NGINX 2 GPU (YOLO11s)

## ตารางบล็อก (แผน vs จริง)

| บล็อก | สกิล | บัญชีแผน | บัญชีจริง | นาทีแผน | นาทีจริง | tokens (ไม่รวม cache read) | ครั้ง | สถานะ | ไฟล์ผล |
|---|---|---|---|---|---|---|---|---|---|
| **B01** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 12.50 | 4.70 | 122,325 | 1 | ok | ✅ hw/docs/REQUIREMENTS.md |
| **B02** | 🧠 yolo | yolo2(ทำ) | yolo2(ทำ), yolo1(ทำ) | 12.50 | 1.85 | 481,446 | 2 | ok | ✅ hw/docs/DESIGN.md |
| B03 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 3.07 | 84,100 | 1 | ok | ✅ hw/docs/TEST-DATA.md |
| **B04** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 18.75 | 4.37 | 103,392 | 1 | ok | ✅ hw/app/web/lib/rules.js |
| **B05** | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 25.00 | 7.78 | 216,162 | 1 | ok | ✅ hw/app/web/package.json |
| B06 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 18.75 | 2.97 | 77,281 | 1 | ok | ✅ hw/app/docker-compose.yml |
| B07 | 🧠 yolo | yolo1(ทำ) | yolo2(ทำ), yolo1(ทำ) | 25.00 | 4.00 | 733,734 | 2 | ok | ✅ hw/app/ai/train/train_yolo.py |
| B08 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ), yolo2(ทำ) | 25.00 | 3.13 | 977,602 | 2 | ok | ✅ hw/app/ai/serve/serve.py |
| B09 | 🔍 review | yolo2(ทำ), cyolo1(ตรวจ) | yolo1(ทำ), cyolo1(ตรวจ), yolo2(ทำ), yolo2(ตรวจ), yolo1(ตรวจ), yolo3(ทำ), yolo4(ทำ), yolo5(ทำ) | 18.12 | 2.72 | 3,380,452 | 44 | bad_output — ไม่ได้ APPROVED ภายใน max_rounds=2 | ✅ hw/test/CODE-REVIEW.md |
| **B10** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 18.75 | 7.63 | 119,363 | 1 | ok | ✅ hw/test/TEST-PLAN.md |
| **B11** | 🔍 review | cyolo1(ทำ), yolo2(ตรวจ) | cyolo1(ทำ), yolo1(ตรวจ) | 9.00 | 4.78 | 240,179 | 4 | ok | ✅ hw/test/PLAN-REVIEW.md |
| **B12** | ⚙️ cyolo | cyolo1(ทำ) | yolo2(ทำ), yolo1(ทำ) | 37.50 | 13.85 | 908,803 | 2 | ok | ✅ hw/test/TEST-REPORT.md |
| **B13** | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 5.00 | 6.78 | 83,113 | 1 | ok | ✅ hw/test/BUG-HUNT.md |
| **B14** | ⚙️ cyolo | cyolo1(ทำ) | yolo1(ทำ) | 18.75 | 16.10 | 306,496 | 1 | ok | ✅ hw/DELIVERY.md |

- tokens รวมของบล็อก **7,834,448** = ผลรวมจาก ledger ของ run (64 การเรียก) **7,834,448** ✅ ตรงกัน
- การเรียกที่ไม่ใช่บล็อก (ตรวจความพร้อม ฯลฯ): 0 ครั้ง · 0 tokens (ไม่นับในตาราง)
- เวลารวม: แผน 157.8 นาที · จริง 266.1 นาที
- บล็อกเสร็จ 13/14

## ภาพ

![Gantt จริง](gantt-actual.png)

![แผน vs จริง](compare.png)

## ความต่างระหว่างแผนกับของจริง

- B02: แผน yolo2(ทำ) → จริง yolo2(ทำ), yolo1(ทำ)
- B05: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- B07: แผน yolo1(ทำ) → จริง yolo2(ทำ), yolo1(ทำ)
- B08: แผน yolo1(ทำ) → จริง yolo1(ทำ), yolo2(ทำ)
- B09: แผน yolo2(ทำ), cyolo1(ตรวจ) → จริง yolo1(ทำ), cyolo1(ตรวจ), yolo2(ทำ), yolo2(ตรวจ), yolo1(ตรวจ), yolo3(ทำ), yolo4(ทำ), yolo5(ทำ)
- B11: แผน cyolo1(ทำ), yolo2(ตรวจ) → จริง cyolo1(ทำ), yolo1(ตรวจ)
- B12: แผน cyolo1(ทำ) → จริง yolo2(ทำ), yolo1(ทำ)
- B13: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- B14: แผน cyolo1(ทำ) → จริง yolo1(ทำ)
- (export ส่งเป็นฝั่ง yolo/cyolo ไม่ผูกบัญชี เพื่อให้ failover ของ agent-team ทำงาน → agent-team เลือกบัญชีในฝั่งเองตามโหลด/โควตา ดู references/run.md)
- event worker_stop:  → โควตา 80% ≥ เกณฑ์ 80%
- event worker_switch: B13 yolo2→yolo1 บัญชี yolo2 หยุดรับงาน: โควตา 80% ≥ เกณฑ์ 80%
- event worker_switch: B09#r1 cyolo1→ cyolo1 ล้มเพราะ limit
- event worker_switch: B09#w2 yolo3→yolo4 yolo3 ล้มเพราะ not_logged_in
- event worker_switch: B09#w2 yolo4→yolo5 yolo4 ล้มเพราะ not_logged_in
- event worker_switch: B09#w2 yolo5→yolo2 yolo5 ล้มเพราะ not_logged_in

## ตัวปรับเวลา k (calib.json)

`/workspace/plans/calib.json`: {"yolo": 0.269, "cyolo": 0.3999, "review": 0.5315}

k = นาทีจริง ÷ นาทีแผน (ก่อนคูณ k) แยกตามสกิล · `plan` ครั้งถัดไปคูณเวลาแต่ละบล็อกด้วย k ของสกิลนั้น
