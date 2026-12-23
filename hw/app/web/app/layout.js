import './globals.css';
import { currentUser } from '../lib/auth.js';
import { canAccess } from '../lib/rules.js';
import { buildStamp } from '../lib/stamp.js';
import LogoutButton from './LogoutButton.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'SiteGate', description: 'ตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์' };

const LINKS = [
  ['submit', '/submit', 'ส่งรูป'], ['results', '/results', 'ผลตรวจ'],
  ['report', '/report', 'รายงานรายวัน'], ['telemetry', '/telemetry', 'สถานะระบบ'],
];

export default async function RootLayout({ children }) {
  const user = await currentUser();
  const stamp = buildStamp();
  return (
    <html lang="th">
      <body>
        <header>
          <strong>SiteGate</strong>
          {/* Plain links: a full load keeps the server time in build-stamp fresh. */}
          <nav>{LINKS.filter(([action]) => canAccess(user, action)).map(([, href, label]) => <a key={href} href={href}>{label}</a>)}</nav>
          {user && <span className="who">{user.username}{user.unit ? ` · ${user.unit}` : ''} <LogoutButton /></span>}
        </header>
        <main>{children}</main>
        <footer data-testid="build-stamp" data-tag={stamp.tag} data-ai-mode={stamp.mode} data-commit={stamp.commit}
          data-utc={stamp.utc} data-instance={stamp.instance ?? undefined}>
          {`${stamp.tag} · AI_MODE=${stamp.mode} · commit ${stamp.commit} · ${stamp.utc}${stamp.instance ? ` · vast ${stamp.instance}` : ''}`}
        </footer>
      </body>
    </html>
  );
}
