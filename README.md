แบบทดสอบจบการศึกษา Teaching CWN

ชื่อ-นามสกุล: พีระเดชน์ เยี่ยงพฤกษาวัลย์
รหัสพนักงาน: 31574
เลขผู้สอบ: 40
repository นี้: แทร็ก A ข้อ 7 SiteGate

แทร็ก A: ข้อ 7 SiteGate
github.com/binypsw/cwn-id40-track-a

แทร็ก B: ข้อ 2 VoiceOfCustomer
github.com/binypsw/cwn-id40-track-b

---

## วิธีเปิดโหมดจำลอง (ไม่ใช้ GPU)

```bash
cd hw/app
cp .env.example .env      # AI_MODE=mock เป็นค่าเริ่มต้น
docker compose up -d --build
# เปิด http://127.0.0.1:3430 · /api/health ตอบเมื่อพร้อม
```

เอกสารอยู่ใน `hw/`: [`DELIVERY.md`](hw/DELIVERY.md) (รายงานส่งมอบ · ข้อจำกัด) · [`PROMPTS.md`](hw/PROMPTS.md) · `hw/plan/` (แผน agent-team) · `hw/docs/` · `hw/test/` · `hw/results/` · `hw/evidence/gif/`
หลักฐานเครื่องเช่าอยู่ที่ branch `evidence-live`

**หมายเหตุ:** repository นี้เป็นการทำ **รอบที่ 2** ของแทร็ก A repository รอบแรกชื่อ `cwn-id40-track-a-old` (เปลี่ยนชื่อไว้ ไม่ใช่งานที่ส่ง)
