import test from 'node:test';
import assert from 'node:assert/strict';
import { withRequestTimeout } from '../src/utils/requestTimeout.js';

test('returns successful responses', async () => {
  assert.equal(await withRequestTimeout(async () => 42), 42);
});

test('times out even when the request never settles', async () => {
  let signal;
  await assert.rejects(withRequestTimeout(s => {
    signal = s;
    return new Promise(() => {});
  }, { timeoutMs: 15 }), /Waktu pemuatan habis/);
  assert.equal(signal.aborted, true);
});

test('cancels an in-flight request on navigation', async () => {
  const controller = new AbortController();
  const pending = withRequestTimeout(() => new Promise(() => {}), { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, /dibatalkan/);
});
