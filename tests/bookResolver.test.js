import test from 'node:test';
import assert from 'node:assert/strict';
import { isCatalogBookId, readCachedBook, resolveBookDetail } from '../src/utils/bookResolver.js';

const id = '/works/OL123W';
test('invalid IDs do not request a detail', async () => {
  for (const value of ['', '%invalid', '/works/not-a-book']) {
    const result = await resolveBookDetail(value, () => assert.fail('unexpected request'));
    assert.equal(result.status, 'missing');
  }
});
test('a successful response returns the requested book', async () => {
  const result = await resolveBookDetail(id, async (key, { signal }) => {
    assert.equal(key, id);
    assert.equal(signal.aborted, false);
    return { id: key, title: 'Fixture' };
  });
  assert.deepEqual(result, { status: 'ready', book: { id, title: 'Fixture' } });
});
test('not found is distinct from a network failure and retry can succeed', async () => {
  assert.equal((await resolveBookDetail(id, async () => { throw Object.assign(new Error('missing'), { status: 404 }); })).status, 'missing');
  await assert.rejects(resolveBookDetail(id, async () => { throw new Error('offline'); }), /offline/);
  assert.equal((await resolveBookDetail(id, async () => ({ id }))).status, 'ready');
});
test('timeout aborts the request even when the fetcher never settles', async () => {
  let requestSignal;
  await assert.rejects(resolveBookDetail(id, (_, { signal }) => {
    requestSignal = signal;
    return new Promise(() => {});
  }, { timeoutMs: 10 }), /Waktu pemuatan habis/);
  assert.equal(requestSignal.aborted, true);
});
test('navigation cancellation aborts an in-flight request', async () => {
  const controller = new AbortController();
  const pending = resolveBookDetail(id, () => new Promise(() => {}), { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, /dibatalkan/);
});

test('restore local books with empty or malformed session storage', () => {
  const book = { id: 'book-123', title: 'Fixture lokal' };
  const session = { getItem: () => '{invalid' };
  const local = { getItem: () => JSON.stringify([book]) };
  assert.deepEqual(readCachedBook(book.id, null, session, local), book);
  assert.equal(readCachedBook('missing', null, session, local), null);
  assert.equal(isCatalogBookId(book.id), false);
  assert.equal(isCatalogBookId(id), true);
});
test('a cache entry for a different ID is ignored', () => {
  const session = { getItem: () => JSON.stringify({ id: '/works/OL999W' }) };
  assert.equal(readCachedBook(id, null, session, { getItem: () => '[]' }), null);
});
test('rapid navigation cancels A while B resolves independently', async () => {
  const controller = new AbortController();
  let finishA;
  const first = resolveBookDetail(id, () => new Promise(resolve => { finishA = resolve; }), { signal: controller.signal });
  controller.abort();
  const second = await resolveBookDetail('/works/OL456W', async key => ({ id: key }));
  finishA({ id });
  await assert.rejects(first, /dibatalkan/);
  assert.equal(second.book.id, '/works/OL456W');
});
