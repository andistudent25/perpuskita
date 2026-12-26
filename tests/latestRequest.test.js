import test from 'node:test';
import assert from 'node:assert/strict';
import { createLatestRequest } from '../src/utils/latestRequest.js';

test('new catalog request cancels and invalidates earlier results', () => {
  const requests = createLatestRequest();
  const first = requests.start();
  const second = requests.start();
  assert.equal(first.signal.aborted, true);
  assert.equal(first.isCurrent(), false);
  assert.equal(second.isCurrent(), true);
  requests.cancel();
  assert.equal(second.signal.aborted, true);
  assert.equal(second.isCurrent(), false);
});

test('a late result cannot replace a newer category', async () => {
  const requests = createLatestRequest();
  let finish;
  let displayed;
  const first = requests.start();
  const late = new Promise(resolve => { finish = resolve; }).then(value => {
    if (first.isCurrent()) displayed = value;
  });
  const second = requests.start();
  if (second.isCurrent()) displayed = 'history';
  finish('science');
  await late;
  assert.equal(displayed, 'history');
});

test('room description is ignored after returning or switching a book', async () => {
  const requests = createLatestRequest();
  let finish;
  let description = null;
  const first = requests.start();
  const delayed = new Promise(resolve => { finish = resolve; }).then(value => {
    if (first.isCurrent()) description = value;
  });
  const second = requests.start();
  if (second.isCurrent()) description = 'B';
  requests.cancel();
  description = null;
  finish('A');
  await delayed;
  assert.equal(description, null);
  assert.equal(second.signal.aborted, true);
});
