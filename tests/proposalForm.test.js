import test from 'node:test';
import assert from 'node:assert/strict';
import { createProposalSubmitter, validateProposal, updateProposalLocally } from '../src/utils/proposalForm.js';

const form = { judul: 'Buku Uji', penulis: 'Penulis Uji', namaPengusul: 'Pengusul Uji', penerbit: '', alasan: '' };
test('local cache failure does not undo confirmed submission', async () => {
  let sent = 0;
  let activity = false;
  const submit = createProposalSubmitter(async () => { sent++; return { id: 42 }; });
  const result = await submit(form);
  const updated = updateProposalLocally([
    () => { throw new Error('storage unavailable'); },
    () => { activity = true; },
  ]);
  assert.equal(result.id, 42);
  assert.equal(updated, false);
  assert.equal(activity, true);
  assert.equal(sent, 1);
});
test('successful local updates are reported complete', () => {
  assert.equal(updateProposalLocally([() => {}]), true);
});
test('required fields are validated before sending', async () => {
  assert.ok(validateProposal({ ...form, judul: '  ' }));
  const submit = createProposalSubmitter(() => assert.fail('unexpected send'));
  await assert.rejects(submit({ ...form, penulis: '' }), /wajib/);
});
test('confirmed response returns the ID and sends the form payload', async () => {
  let payload;
  const submit = createProposalSubmitter(async data => { payload = data; return { id: 42 }; });
  assert.deepEqual(await submit(form), { id: 42 });
  assert.deepEqual(payload, { type: 'usulan-buku', ...form });
});
test('failure and missing confirmation do not report success or change the form', async () => {
  const original = { ...form };
  const fail = createProposalSubmitter(async () => { throw new Error('offline'); });
  await assert.rejects(fail(form), /offline/);
  const unconfirmed = createProposalSubmitter(async () => ({}));
  await assert.rejects(unconfirmed(form), /belum diterima/);
  assert.deepEqual(form, original);
});
test('concurrent submits send once and allow retry after failure', async () => {
  let calls = 0;
  let reject;
  const submit = createProposalSubmitter(() => {
    calls++;
    return calls === 1 ? new Promise((_, r) => { reject = r; }) : Promise.resolve({ id: 7 });
  });
  const first = submit(form);
  assert.deepEqual(await submit(form), { ignored: true });
  assert.equal(calls, 1);
  reject(new Error('timeout'));
  await assert.rejects(first, /timeout/);
  assert.deepEqual(await submit(form), { id: 7 });
  assert.equal(calls, 2);
});
