import LoginForm from './LoginForm.js';

// Never redirects, even with a session: denied users must stay here (V14).
export default async function LoginPage({ searchParams }) {
  const { denied } = await searchParams;
  return (
    <section className="card narrow">
      <h1>เข้าสู่ระบบ</h1>
      {typeof denied === 'string' && <p className="notice">บัญชีนี้ไม่มีสิทธิ์เปิดหน้า {denied}</p>}
      <LoginForm />
    </section>
  );
}
