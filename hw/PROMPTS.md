# PROMPTS · พรอมต์ที่ใช้จริง (แทร็ก A · SiteGate · รอบที่ 2)

## ส่วนที่ทีม AI (agent-team) เขียนโค้ดและเอกสาร

พรอมต์ของทุกบล็อก (B01–B14) ถูกประกอบอัตโนมัติโดย `dag-planner` จาก `plan/blocks.json` (ฟิลด์ `title` · `detail` · `done` · `output` · `depends_on`) และส่งให้ agent ผ่าน `agent-team` · ข้อความที่ agent ได้รับจริงของแต่ละบล็อกอยู่ที่ `plan/agent-team/` (ไฟล์ `state.json` ช่อง `prompt` ต่อบล็อก และ `ledger.jsonl`) ข้อความหลักเหมือนกันทุกบล็อก: เป้าหมายรวม · ชื่อบล็อก · รายละเอียด · "อ่านโจทย์ที่ `_inputs/07_sitegate.md` และ `_inputs/README_central.md`" · tag `hw-40a-jfk4by` · ห้ามเปิดโค้ดของผู้สอบคนอื่น · ห้ามใส่ key จริง · ไฟล์ผล · เกณฑ์เสร็จ · ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่าน

## ส่วนที่ผู้สอบสั่งผู้ช่วย AI (Claude Code) ในเซสชันหลัก

ผู้ช่วย AI ในเซสชันนี้ทำงานส่วนอื่นโดยไม่ผ่าน agent-team: เช่า GPU · เปิด recorder · รันสคริปต์ `run_all_remote.sh` ที่ B07/B08 เขียน · ต่อเว็บกับ tunnel · อัด GIF/วิดีโอ · ปิดงาน · คัดลอกผล · เขียนเอกสาร `COMPARE.md` `SERVING.md` `E2E.md` `cost.md` `DELIVERY.md` `PLAN.md` (ข้อ 4) · คำสั่งของผู้สอบเป็นข้อความสนทนา ไม่ได้บันทึกเป็นไฟล์พรอมต์แยกรายขั้นไว้ทัน จึง **ไม่มีไฟล์พรอมต์ครบรายขั้นของส่วนนี้** (ขาดตามข้อกำหนดข้อ "พรอมต์ทุกขั้นที่ใช้จริงเก็บใน hw/PROMPTS.md")

## ที่มาของโค้ดฝั่ง dashboard และ timelapse

`hw/app/dashboard/` (Live Training Dashboard · จับภาพ · วิดีโอ backcheck · GIF) **คัดลอกจากรอบแรกของผู้สอบเอง** (`cwn-id40-track-a-old`) ไม่ได้เขียนโดย agent-team รอบนี้ · ใช้ซ้ำโดยไม่แก้โค้ด
