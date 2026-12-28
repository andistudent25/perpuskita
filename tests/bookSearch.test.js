import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchesBookSearch, sortBySearchRelevance, searchTokens,
} from '../src/services/bookSearch.js';

const audit = { title: 'AUDIT-LOCAL-20261227 Buku', authors: ['Tim Audit'] };
const unrelated = { title: 'Local History of Audit', authors: ['Someone'] };
const localOnly = { title: 'Local Cooking', authors: ['Chef'] };
const auditOnly = { title: 'Audit Keuangan', authors: ['Akuntan'] };

test('pencarian AUDIT-LOCAL hanya cocok buku dengan semua token', () => {
  assert.deepEqual(searchTokens('AUDIT-LOCAL'), ['audit', 'local']);
  assert.equal(matchesBookSearch(audit, 'AUDIT-LOCAL'), true);
  assert.equal(matchesBookSearch(unrelated, 'AUDIT-LOCAL'), true);
  assert.equal(matchesBookSearch(localOnly, 'AUDIT-LOCAL'), false);
  assert.equal(matchesBookSearch(auditOnly, 'AUDIT-LOCAL'), false);
});

test('token terbagi judul/penulis TIDAK cocok; satu field saja', () => {
  const book = { title: 'Pemrograman Dasar', authors: ['Donald Knuth'] };
  assert.equal(matchesBookSearch(book, 'pemrograman knuth'), false);
  assert.equal(matchesBookSearch(book, 'pemrograman dasar'), true);
  assert.equal(matchesBookSearch(book, 'donald knuth'), true);
  assert.equal(matchesBookSearch(book, ''), true);
});

test('AUDIT-LOCAL: token beda field tidak menarik buku lain', () => {
  // Kasus 9 hasil: "audit" di satu field, "local" di field lain.
  const crossA = { title: 'Audit Keuangan Daerah', authors: ['Local Press'] };
  const crossB = { title: 'Local History', authors: ['Tim Audit'] };
  const titleOnly = { title: 'AUDIT-LOCAL-20261227 Buku', authors: ['Tim Audit'] };
  const authorOnly = { title: 'Buku Uji', authors: ['Audit Local'] };
  assert.equal(matchesBookSearch(crossA, 'AUDIT-LOCAL'), false);
  assert.equal(matchesBookSearch(crossB, 'AUDIT-LOCAL'), false);
  assert.equal(matchesBookSearch(titleOnly, 'AUDIT-LOCAL'), true);
  assert.equal(matchesBookSearch(authorOnly, 'AUDIT-LOCAL'), true);
});

test('token potongan kata tidak cocok (auditing/locality)', () => {
  const loose = { title: 'Auditing Locality Governments', authors: ['X'] };
  assert.equal(matchesBookSearch(loose, 'AUDIT-LOCAL'), false);
  assert.equal(matchesBookSearch(audit, 'AUDIT-LOCAL'), true);
});

test('buku database posted diutamakan dari hasil Open Library', () => {
  const dbBook = { ...audit, source: 'database', dbId: 'uuid-1' };
  const sorted = sortBySearchRelevance([unrelated, dbBook], 'AUDIT-LOCAL');
  assert.equal(sorted[0].dbId, 'uuid-1');
});

test('judul persis diutamakan saat relevan', () => {
  const books = [
    { title: 'Buku AUDIT-LOCAL-20261227 Edisi Lain', authors: [] },
    audit,
    unrelated,
  ];
  const sorted = sortBySearchRelevance(books, 'AUDIT-LOCAL-20261227 Buku');
  assert.equal(sorted[0].title, 'AUDIT-LOCAL-20261227 Buku');
});
