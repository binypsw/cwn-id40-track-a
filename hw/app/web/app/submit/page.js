import { requirePage } from '../../lib/auth.js';
import SubmitForm from './SubmitForm.js';

export default async function SubmitPage() {
  const user = await requirePage('submit', '/submit');
  return (
    <section className="card">
      <h1>ส่งรูปตรวจ · ไซต์ {user.unit}</h1>
      <p>JPG หรือ PNG ไม่เกิน 5 MB ต่อรูป · ชุดปกติ 1–30 รูป · ชุดด่วน 1–5 รูป</p>
      <SubmitForm />
    </section>
  );
}
