import { requirePage } from '../../lib/auth.js';
import { telemetry } from '../../lib/data.js';
import TelemetryView from './TelemetryView.js';

export default async function TelemetryPage() {
  await requirePage('telemetry', '/telemetry');
  return (
    <section>
      <h1>สถานะระบบ</h1>
      <TelemetryView initial={JSON.parse(JSON.stringify(await telemetry()))} />
    </section>
  );
}
