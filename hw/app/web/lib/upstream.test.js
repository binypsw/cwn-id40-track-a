import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upstreamResults, upstreamState } from './upstream.js';

const A = '127.0.0.1:8101', B = '127.0.0.1:8201';

test('last address answered, earlier ones failed over', () => {
  assert.deepEqual(upstreamResults(A, 200), [{ addr: A, ok: true }]);
  assert.deepEqual(upstreamResults(A, 500), [{ addr: A, ok: true }]);
  assert.deepEqual(upstreamResults(`${B}, ${A}`, 200), [{ addr: B, ok: false }, { addr: A, ok: true }]);
  for (const code of [502, 504]) assert.deepEqual(upstreamResults(A, code), [{ addr: A, ok: false }]);
});
test('group names and missing headers never become an upstream row', () => {
  assert.deepEqual(upstreamResults('sitegate_ai', 502), []);
  assert.deepEqual(upstreamResults(null, 401), []);
});
test('state at 29.999 / 30.000 / 30.001 s while the other upstream answers', () => {
  const now = 1_000_000;
  const other = { last_result: 'ok', last_ok_at: now };
  for (const [age, state] of [[29_999, 'up'], [30_000, 'up'], [30_001, 'down']]) {
    const row = { last_result: 'ok', last_ok_at: now - age };
    assert.equal(upstreamState(row, [row, other], now), state);
    assert.equal(upstreamState(row, [row], now), 'up');
  }
  const failed = { last_result: 'fail', last_ok_at: now };
  assert.equal(upstreamState(failed, [failed], now), 'down');
});
