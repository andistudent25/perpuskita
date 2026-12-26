import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAisles } from '../src/utils/loadAisles.js';

const aisles = [{ subject: 'science' }, { subject: 'history' }];
test('one failed aisle does not discard available books', async () => {
  const result = await loadAisles(aisles, async subject => {
    if (subject === 'history') throw new Error('offline');
    return [{ title: 'Biology' }];
  });
  assert.equal(result[0].books[0].title, 'Biology');
  assert.equal(result[1].unavailable, true);
  assert.deepEqual(result[1].books, []);
});
test('a stalled aisle times out and aborts', async () => {
  let requestSignal;
  const result = await loadAisles([aisles[0]], (_, limit, { signal }) => {
    assert.equal(limit, 96);
    requestSignal = signal;
    return new Promise(() => {});
  }, { timeoutMs: 10 });
  assert.equal(result[0].unavailable, true);
  assert.equal(requestSignal.aborted, true);
});
test('cancelled loads do not start requests', async () => {
  const controller = new AbortController();
  controller.abort();
  const result = await loadAisles(aisles, () => assert.fail('unexpected request'), { signal: controller.signal });
  assert.ok(result.every(a => a.unavailable));
});
