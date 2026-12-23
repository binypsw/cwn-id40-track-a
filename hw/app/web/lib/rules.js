// SiteGate · hw-40a-jfk4by · shared by Next.js and the dispatcher.
// Run boundary tests with node --test hw/app/web/lib/rules.js
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ATTEMPTS = 3;
export const TIMEOUT_MS = 60_000;
export const OVERRIDE_STATUSES = Object.freeze(['OK', 'WARN', 'ALERT', 'INVALID']);
const UNITS = ['U1', 'U2'];
const DEFAULT_BUG_MODE = process.env.BUG_MODE === '1' && process.env.AI_MODE !== 'gpu';

// FR-20: the mock test deployment can opt into three boundary faults.
function bugOn(rule, enabled) {
  return enabled === true && ['R1', 'R2', 'R3'].includes(rule);
}

export function isValidAnswer(answer) {
  return answer !== null && typeof answer === 'object' && !Array.isArray(answer)
    && ['P', 'NH', 'NM', 'NV'].every(key =>
      Object.hasOwn(answer, key) && Number.isInteger(answer[key])
      && answer[key] >= 0 && answer[key] <= 999);
}

// G7: return the highest severity first. A malformed response is a G5 failure.
export function statusOf(answer, bugMode = DEFAULT_BUG_MODE) {
  if (!isValidAnswer(answer)) throw new TypeError('Invalid SiteGate answer');
  const { P, NH, NM, NV } = answer;
  if (P === 0 || P >= 16) return 'INVALID'; // R4
  if (NH >= (bugOn('R1', bugMode) ? 2 : 1)) return 'ALERT';
  if (NM >= (bugOn('R2', bugMode) ? 3 : 2)) return 'ALERT';
  const vest = NV * 100;
  const half = 50 * P;
  if (vest > half || (bugOn('R3', bugMode) && vest === half)) return 'ALERT';
  if (NM >= 1 || NV >= 1) return 'WARN';
  return 'OK';
}

export function isUrgent(value) {
  return value === true || value === 'true' || value === 'on';
}

// G1–G3: use File metadata only. Return null on success or the first rejection.
export function validateBatch(files, urgent = false) {
  if (!Array.isArray(files) || files.length < 1 || files.length > 30) {
    return { status: 400, code: 'G1_BATCH_SIZE', message: 'กรุณาเลือก 1–30 รูปต่อชุด' };
  }
  for (const file of files) {
    if (typeof file?.name !== 'string' || !/\.(jpe?g|png)$/i.test(file.name)) {
      return { status: 400, code: 'G2_FILE_TYPE', message: 'รับเฉพาะไฟล์ JPG หรือ PNG' };
    }
    if (!Number.isInteger(file.size) || file.size < 1 || file.size > MAX_FILE_BYTES) {
      return { status: 400, code: 'G2_FILE_SIZE', message: 'ไฟล์ต้องไม่ว่างและมีขนาดไม่เกิน 5 MB ต่อรูป' };
    }
  }
  if (isUrgent(urgent) && files.length > 5) {
    return { status: 400, code: 'G3_URGENT_SIZE', message: 'ชุดด่วนส่งได้ไม่เกิน 5 รูป' };
  }
  return null;
}

// G4: under dispatcher_state lock, pick the oldest id in this group.
// true = urgent, false = normal, null = no pick. Commit streak only after a pick.
export function chooseUrgent(hasUrgent, hasNormal, urgentStreak, paused = false) {
  if (paused || (!hasUrgent && !hasNormal)) return null;
  return Boolean(hasUrgent && (!hasNormal || urgentStreak < 4));
}

// G5: attempts is persisted before each send, including a claim recovered after a crash.
export function nextAttempt(attempts) {
  if (!Number.isInteger(attempts) || attempts < 0 || attempts >= MAX_ATTEMPTS) return null;
  return attempts + 1;
}

export function leaseStatus(attempts, leaseUntilMs, nowMs) {
  if (nowMs <= leaseUntilMs) return 'PROCESSING';
  return nextAttempt(attempts) === null ? 'ERROR' : 'QUEUED';
}

export function attemptOutcome({ attempt, httpStatus, elapsedMs, answer }) {
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > MAX_ATTEMPTS) {
    throw new RangeError('Expected attempt 1–3');
  }
  if (httpStatus === 200 && elapsedMs >= 0 && elapsedMs <= TIMEOUT_MS
      && Number.isFinite(elapsedMs) && isValidAnswer(answer)) {
    return statusOf(answer);
  }
  return attempt === MAX_ATTEMPTS ? 'ERROR' : 'PROCESSING';
}

// G6: pass count(*) of normal QUEUED + PROCESSING across both sites under lock.
export function checkQueue(pending, n, urgent = false) {
  if (isUrgent(urgent)) return null;
  pending = Number(pending); // pg returns bigint as a decimal string
  if (!Number.isSafeInteger(pending) || pending < 0 || !Number.isInteger(n) || n < 1) {
    throw new RangeError('Invalid queue counts');
  }
  const excess = pending + n - 200;
  if (excess <= 0) return null;
  const retry_after = Math.ceil(excess / 8) * 60;
  return {
    status: 429, code: 'G6_QUEUE_FULL', pending, n, retry_after,
    message: `คิวรูปปกติเต็ม (ค้าง ${pending} + ใหม่ ${n} เกิน 200) ลองใหม่ใน ${retry_after} วินาที`,
  };
}

// G12: user is the trusted session. Supply unit for each site-specific operation.
export function canAccess(user, action, unit) {
  if (unit !== undefined && !UNITS.includes(unit)) return false;
  switch (user?.role) {
    case 'staff':
      return (action === 'submit' || action === 'results') && UNITS.includes(user.unit)
        && (unit === undefined || unit === user.unit);
    case 'reviewer':
      return ['results', 'override', 'report'].includes(action);
    case 'admin':
      return action === 'telemetry';
    default:
      return false;
  }
}

export function isFinalStatus(status) {
  return status === 'ERROR' || OVERRIDE_STATUSES.includes(status);
}

// G8: validate after authentication. Persist trimmed reason and current status
// in the audit row. Only items.status changes, never items.original_status.
export function validateOverride(status, reason, currentStatus) {
  if (!OVERRIDE_STATUSES.includes(status)) {
    return { status: 400, code: 'G8_BAD_STATUS', message: 'เลือกสถานะใหม่ให้ถูกต้อง' };
  }
  if (typeof reason !== 'string' || [...reason.trim()].length < 10) {
    return { status: 400, code: 'G8_REASON_SHORT', message: 'กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร' };
  }
  if (!isFinalStatus(currentStatus)) {
    return { status: 409, code: 'NOT_FINAL', message: 'รอให้การตรวจเสร็จก่อนแก้ผล' };
  }
  return null;
}

// Call with a locked item and the authenticated user. The caller writes both
// changes in one transaction and supplies the audit timestamp from the DB.
export function planOverride(user, item, status, reason) {
  if (!canAccess(user, 'override', item.unit)) {
    return { error: { status: user ? 403 : 401, code: user ? 'FORBIDDEN' : 'UNAUTHORIZED' } };
  }
  const error = validateOverride(status, reason, item.status);
  if (error) return { error };
  return {
    item: { ...item, status },
    audit: {
      item_id: item.id, old_status: item.status, new_status: status,
      reason: reason.trim(), user_id: user.id,
    },
  };
}

// G9: use received_at for the day and the current status for the counts (DESIGN §8.3).
const thaiDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' });
export function bangkokDate(instant) {
  return thaiDay.format(new Date(instant));
}

export function reportRow({ unit, ok = 0, warn = 0, alert = 0, invalid = 0, error = 0 }) {
  const counts = [ok, warn, alert, invalid, error].map(Number);
  if (!UNITS.includes(unit) || counts.some(n => !Number.isSafeInteger(n) || n < 0)) {
    throw new RangeError('Invalid report row');
  }
  [ok, warn, alert, invalid, error] = counts;
  const d = ok + warn + alert;
  // Integer half-up to tenths of a percent. G10 compares the rounded value.
  const tenths = d === 0 ? null : Math.floor((ok * 2000 + d) / (2 * d));
  return {
    unit, total: d + invalid + error, ok, warn, alert, invalid, error,
    ok_rate: tenths === null ? 'NA' : `${Math.floor(tenths / 10)}.${tenths % 10}`,
    alert_flag: tenths !== null && tenths < 900 ? 'red' : 'none',
  };
}

// G11: same counts and formatting as the JSON report, including empty sites.
export function reportCsv(date, rows) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError('Invalid report date');
  const lines = ['date,unit,total,ok,warn,alert,invalid,error,ok_rate'];
  for (const unit of UNITS) {
    const row = reportRow(rows.find(r => r.unit === unit) ?? { unit });
    lines.push([date, unit, row.total, row.ok, row.warn, row.alert, row.invalid,
      row.error, row.ok_rate].join(','));
  }
  return lines.join('\n') + '\n';
}

// Only register tests when this file is itself the test entry point.
// Keep Node test modules out of the Next.js dependency graph.
if (process.env.NODE_TEST_CONTEXT && process.argv[1]?.endsWith('/rules.js')) {
  const { test } = process.getBuiltinModule('node:test');
  const assert = process.getBuiltinModule('node:assert/strict');
  const base = Object.freeze({ P: 5, NH: 0, NM: 0, NV: 0 });

  for (const [rule, key, inputs, expected] of [
    ['R1', 'NH', [0, 1, 2], ['OK', 'ALERT', 'ALERT']],
    ['R2', 'NM', [0, 1, 2, 3], ['OK', 'WARN', 'ALERT', 'ALERT']],
    ['R3', 'NV', [1, 2, 3], ['WARN', 'WARN', 'ALERT']],
    ['R4', 'P', [0, 1, 2, 15, 16, 17], ['INVALID', 'OK', 'OK', 'OK', 'INVALID', 'INVALID']],
  ]) {
    inputs.forEach((value, i) => {
      const answer = { ...base, P: rule === 'R3' ? 4 : 5, [key]: value };
      test(`TC-${rule}-${i + 1} ${key}=${value}`, () => assert.equal(statusOf(answer), expected[i]));
    });
  }
  test('G7 precedence, odd group sizes and the TC-MOCK-1 default answer', () => {
    for (const [P, NH, NM, NV, expected] of [
      [16, 1, 0, 0, 'INVALID'], [0, 1, 1, 1, 'INVALID'], [5, 0, 1, 3, 'ALERT'],
      [5, 1, 1, 1, 'ALERT'], [6, 0, 1, 3, 'WARN'], [4, 0, 0, 0, 'OK'],
      [5, 0, 0, 2, 'WARN'], [5, 0, 0, 3, 'ALERT'], [3, 0, 0, 0, 'OK'],
    ]) assert.equal(statusOf({ P, NH, NM, NV }), expected);
  });

  const file = Object.freeze({ name: 'gate.jpg', size: 1 });
  const files = n => Array(n).fill(file);
  test('G1 and G3 whole-batch limits', () => {
    assert.deepEqual([true, 'true', 'on', false, 'false', null].map(isUrgent),
      [true, true, true, false, false, false]);
    for (const urgent of [false, true]) {
      for (const n of [0, 1, 2, 4, 5, 6, 29, 30, 31]) {
        const expected = n === 0 || n === 31 ? 'G1_BATCH_SIZE'
          : urgent && n >= 6 ? 'G3_URGENT_SIZE' : undefined;
        assert.equal(validateBatch(files(n), urgent)?.code, expected, `n=${n} urgent=${urgent}`);
      }
    }
  });
  test('G2 inclusive byte limits, extensions and validation order', () => {
    for (const size of [1, 2, 5242879, 5242880]) {
      assert.equal(validateBatch(Array(30).fill({ ...file, size })), null);
    }
    for (const size of [0, 5242881]) {
      assert.equal(validateBatch([...files(29), { ...file, size }]).code, 'G2_FILE_SIZE');
    }
    assert.equal(validateBatch(['a.jpg', 'b.JPEG', 'c.PNG'].map(name => ({ name, size: 1 }))), null);
    for (const name of ['x.gif', 'a.png.txt', 'jpg']) {
      assert.equal(validateBatch([...files(5), { name, size: 1 }], true).code, 'G2_FILE_TYPE');
    }
  });

  test('G4 paused, empty, normal-only and urgent-only queues', () => {
    assert.equal(chooseUrgent(true, true, 0, true), null);
    assert.equal(chooseUrgent(false, false, 0), null);
    assert.equal(chooseUrgent(false, true, 0), false);
    for (const streak of [3, 4, 5, 6]) {
      assert.equal(chooseUrgent(true, true, streak), streak === 3);
      assert.equal(chooseUrgent(true, false, streak), true);
    }
  });
  test('G4 V9 ten urgent and ten normal picks', () => {
    let urgent = 10, normal = 10, streak = 0, sequence = '';
    for (let i = 0; i < 20; i++) {
      const pick = chooseUrgent(urgent > 0, normal > 0, streak);
      if (pick) { urgent--; streak++; sequence += 'U'; }
      else { normal--; streak = 0; sequence += 'N'; }
    }
    assert.equal(sequence, 'UUUUNUUUUNUUNNNNNNNN');
  });

  const response = { attempt: 1, httpStatus: 200, elapsedMs: 100, answer: base };
  test('G5 valid integer fields only, malformed payloads consume attempts', () => {
    for (const key of Object.keys(base)) {
      for (const n of [0, 1, 998, 999]) assert.ok(isValidAnswer({ ...base, [key]: n }));
      for (const n of [-1, 1000, 1.5, '1', null, undefined, NaN, true]) {
        assert.equal(isValidAnswer({ ...base, [key]: n }), false);
      }
    }
    for (const answer of [null, {}, [], 'bad json', { P: 5, NH: 0, NV: 0 }]) {
      assert.throws(() => statusOf(answer), TypeError);
      assert.equal(attemptOutcome({ ...response, answer }), 'PROCESSING');
      assert.equal(attemptOutcome({ ...response, answer, attempt: 3 }), 'ERROR');
    }
  });
  test('G5 exact timeout and HTTP 200 required', () => {
    for (const elapsedMs of [59999, 60000, 60001]) {
      assert.equal(attemptOutcome({ ...response, elapsedMs }), elapsedMs <= 60000 ? 'OK' : 'PROCESSING');
    }
    for (const httpStatus of [0, 201, 401, 422, 500, 502, 503, 504]) {
      assert.equal(attemptOutcome({ ...response, httpStatus }), 'PROCESSING');
    }
  });
  test('G5 fail2, poison and recovered claims cannot send a fourth time', () => {
    assert.deepEqual([999, 1000, 1001].map(now => leaseStatus(2, 1000, now)),
      ['PROCESSING', 'PROCESSING', 'QUEUED']);
    assert.equal(leaseStatus(3, 1000, 1001), 'ERROR');
    assert.deepEqual([0, 1, 2, 3].map(nextAttempt), [1, 2, 3, null]);
    for (const [codes, expected] of [
      [[200], ['WARN']], [[503, 200], ['PROCESSING', 'WARN']],
      [[500, 500, 200], ['PROCESSING', 'PROCESSING', 'WARN']],
      [[500, 500, 500], ['PROCESSING', 'PROCESSING', 'ERROR']],
    ]) {
      assert.deepEqual(codes.map((httpStatus, i) => attemptOutcome({
        ...response, answer: { ...base, NM: 1 }, attempt: i + 1, httpStatus,
      })), expected);
    }
    assert.throws(() => attemptOutcome({ ...response, attempt: 4 }), RangeError);
  });

  test('G6 full queue, Retry-After steps, urgent bypass and pg bigint', () => {
    assert.throws(() => checkQueue(-1, 1), RangeError);
    assert.throws(() => checkQueue(0, 0), RangeError);
    assert.equal(checkQueue(198, 1), null);
    assert.equal(checkQueue('199', 1), null);
    assert.equal(checkQueue(200, 5, true), null);
    assert.equal(checkQueue(200, 1, 'false').status, 429);
    for (const [pending, n, delay] of [
      [199, 2, 60], [200, 1, 60], [200, 7, 60], [200, 8, 60], [200, 9, 120],
      [195, 15, 120], [200, 15, 120], [200, 16, 120], [200, 17, 180],
      [200, 23, 180], [200, 24, 180], [200, 25, 240], [200, 30, 240],
    ]) {
      const result = checkQueue(pending, n);
      assert.equal(result.status, 429);
      assert.equal(result.code, 'G6_QUEUE_FULL');
      assert.equal(result.retry_after, delay);
    }
  });

  test('G8 trim before counting Unicode code points and allow only final items', () => {
    for (const short of ['ผ่าน', '  123456789  ', '12345678😀', '😀'.repeat(9), null, '   ']) {
      assert.equal(validateOverride('OK', short, 'WARN').code, 'G8_REASON_SHORT');
    }
    for (const reason of ['1234567890', ' 12345678901 ', '😀'.repeat(10), 'ก้'.repeat(5)]) {
      for (const status of ['OK', 'WARN', 'ALERT', 'INVALID']) {
        assert.equal(validateOverride(status, reason, 'ERROR'), null);
      }
    }
    for (const status of ['ERROR', 'QUEUED', 'PROCESSING', 'unknown']) {
      assert.equal(validateOverride(status, '1234567890', 'OK').code, 'G8_BAD_STATUS');
    }
    for (const status of ['QUEUED', 'PROCESSING']) {
      assert.equal(validateOverride('OK', '1234567890', status).status, 409);
    }
  });

  test('G8 repeated corrections preserve the first result and audit each change', () => {
    const item = Object.freeze({ id: 1, unit: 'U1', status: 'WARN', original_status: 'WARN' });
    const user = { id: 3, role: 'reviewer' };
    const first = planOverride(user, item, 'OK', '  12345678ก้  ');
    assert.deepEqual(first.audit, {
      item_id: 1, user_id: 3, old_status: 'WARN', new_status: 'OK', reason: '12345678ก้',
    });
    const second = planOverride(user, first.item, 'ALERT', '12345678901');
    assert.equal(second.audit.old_status, 'OK');
    assert.equal(second.item.original_status, 'WARN');
    assert.equal(second.item.status, 'ALERT');
    assert.equal(planOverride(user, item, 'OK', 'short').error.status, 400);
    for (const role of ['staff', 'admin']) {
      assert.equal(planOverride({ role }, item, 'OK', '1234567890').error.status, 403);
    }
    assert.equal(planOverride(null, item, 'OK', '1234567890').error.status, 401);
  });

  test('G9 Thai midnight is inclusive and independent of server timezone', () => {
    assert.equal(bangkokDate('2026-12-22T16:59:59.999Z'), '2026-12-22');
    assert.equal(bangkokDate('2026-12-22T17:00:00.000Z'), '2026-12-23');
    assert.equal(bangkokDate('2026-12-22T17:00:00.001Z'), '2026-12-23');
  });
  test('G9–G10 denominator, exact half-up and comparison after rounding', () => {
    for (const [ok, d, rate, flag] of [
      [0, 0, 'NA', 'none'], [1, 1, '100.0', 'none'], [0, 1, '0.0', 'red'],
      [71, 80, '88.8', 'red'], [62, 69, '89.9', 'red'], [9, 10, '90.0', 'none'],
      [82, 91, '90.1', 'none'], [1799, 2000, '90.0', 'none'], [8, 10, '80.0', 'red'],
      [1, 2, '50.0', 'red'], [63, 71, '88.7', 'red'], [79, 89, '88.8', 'red'],
      [170, 189, '89.9', 'red'], [188, 209, '90.0', 'none'],
    ]) {
      const row = reportRow({ unit: 'U1', ok: String(ok), alert: d - ok, invalid: 5, error: 2 });
      assert.deepEqual([row.total, row.ok_rate, row.alert_flag], [d + 7, rate, flag]);
    }
  });
  test('G11 exact CSV order, empty site, no BOM and LF line endings', () => {
    assert.throws(() => reportRow({ unit: 'U1', warn: -1 }), RangeError);
    assert.throws(() => reportRow({ unit: 'U3' }), RangeError);
    assert.throws(() => reportCsv('23/12/2026', []), RangeError);
    const row = reportRow({ unit: 'U1', ok: 9, warn: 1, invalid: 5, error: 2 });
    assert.equal(reportCsv('2026-12-23', [row]),
      'date,unit,total,ok,warn,alert,invalid,error,ok_rate\n' +
      '2026-12-23,U1,17,9,1,0,5,2,90.0\n2026-12-23,U2,0,0,0,0,0,0,NA\n');
  });
  test('FR-20 mock fault injection is opt-in for three boundaries', () => {
    for (const [answer, normal, injected] of [
      [{ ...base, NH: 1 }, 'ALERT', 'OK'],
      [{ ...base, NM: 2 }, 'ALERT', 'WARN'],
      [{ ...base, P: 4, NV: 2 }, 'WARN', 'ALERT'],
    ]) {
      assert.equal(statusOf(answer, false), normal);
      assert.equal(statusOf(answer, true), injected);
    }
    assert.equal(statusOf({ ...base, P: 16, NH: 1 }, true), 'INVALID');
  });
  test('G12 role matrix and site isolation', () => {
    const actions = ['submit', 'results', 'override', 'report', 'telemetry', 'unknown'];
    for (const [user, expected] of [
      [null, []], [{ role: 'unknown' }, []], [{ role: 'staff' }, []],
      [{ role: 'staff', unit: 'U1' }, ['submit', 'results']],
      [{ role: 'reviewer' }, ['results', 'override', 'report']],
      [{ role: 'admin' }, ['telemetry']],
    ]) assert.deepEqual(actions.filter(action => canAccess(user, action)), expected);
    for (const unit of ['U1', 'U2']) {
      const staff = { role: 'staff', unit };
      for (const action of ['submit', 'results']) {
        assert.ok(canAccess(staff, action, unit));
        assert.equal(canAccess(staff, action, unit === 'U1' ? 'U2' : 'U1'), false);
      }
      assert.ok(canAccess({ role: 'reviewer' }, 'results', unit));
    }
    assert.equal(canAccess({ role: 'reviewer' }, 'results', 'U3'), false);
  });
}
