import test from 'node:test';
import assert from 'node:assert/strict';
import { countCatalog, incompleteSubjects } from '../src/services/catalogCounts.js';

test('hitungan katalog sama untuk statistik publik dan admin', () => {
  const posted = [
    { id: 'db-1', title: 'AUDIT-LOCAL Buku', authors: ['Tim Audit'], category: 'Pemrograman' },
  ];
  const catalogRows = [
    { id: '/works/1', title: 'Clean Code', authors: ['Robert Martin'], category: 'Pemrograman' },
    { id: '/works/2', title: 'Clean Code', authors: ['Robert Martin'], category: 'Sains' },
    { id: '/works/3', title: 'Sapiens', authors: ['Yuval Noah Harari'], category: 'Sains' },
    { id: '/works/4', title: 'Disembunyikan', authors: ['X'], category: 'Fiksi' },
  ];
  const counts = countCatalog({
    posted,
    catalogRows,
    overrides: { '/works/4': { hidden: true } },
  });
  assert.equal(counts.total, 3);
  assert.equal(counts.postedCounted, 1);
  assert.equal(counts.catalogCounted, 2);
  assert.equal(counts.counts.Pemrograman, 2);
  assert.equal(counts.counts.Sains, 1);
  assert.equal(counts.countsByNorm.pemrograman, 2);
});

test('total selalu sama dengan jumlah per-kategori, termasuk katalog sebagian', () => {
  // Kasus publik 127 vs admin 145: sebagian subjek OL pulang
  // kurang. Definisi tetap satu: total = posted + OL dedupe,
  // dan total wajib sama dengan jumlah seluruh per-kategori.
  const posted = [
    { id: 'db-1', title: 'AUDIT-LOCAL Buku', authors: ['Tim Audit'], category: 'Koleksi Baru' },
  ];
  const catalogRows = [];
  for (const label of ['Pemrograman', 'Sains', 'Sejarah', 'Fiksi', 'Bisnis', 'Seni']) {
    for (let i = 0; i < 3; i += 1) {
      catalogRows.push({
        id: `/works/${label}-${i}`, title: `Buku ${label} ${i}`,
        authors: [`Penulis ${label}`], category: label,
      });
    }
  }
  // Duplikat judul+penulis antar kategori tidak dihitung dua kali.
  catalogRows.push({ id: '/works/dup', title: 'Buku Sains 0', authors: ['Penulis Sains'], category: 'Fiksi' });
  const counts = countCatalog({ posted, catalogRows, overrides: {} });
  const sumPerCategory = counts.perCategory.reduce((sum, row) => sum + row.value, 0);
  assert.equal(counts.total, 19);
  assert.equal(counts.postedCounted, 1);
  assert.equal(counts.catalogCounted, 18);
  assert.equal(sumPerCategory, counts.total);
  assert.equal(counts.counts['Koleksi Baru'], 1);
});

test('incompleteSubjects menandai subjek <24 dan per-kategori akhir <24', () => {
  // Kasus Statistik 127: lima kategori 25, Fiksi tampil 2 tanpa
  // peringatan. Flag wajib sampai UI dari results mentah maupun
  // hitungan per-kategori akhir.
  const mk = (label, n) => ({
    key: label.toLowerCase(), label,
    books: Array.from({ length: n }, (_, i) => ({ id: `${label}-${i}` })),
  });
  const results = [mk('Pemrograman', 24), mk('Fiksi', 1)];
  assert.deepEqual(incompleteSubjects(results), [
    { key: 'fiksi', label: 'Fiksi', got: 1 },
  ]);
  const counts = { perCategory: [
    { label: 'Pemrograman', value: 25 },
    { label: 'Fiksi', value: 2 },
    { label: 'Koleksi Baru', value: 1 },
  ] };
  const flagged = incompleteSubjects([mk('Pemrograman', 24), mk('Fiksi', 24)], counts);
  assert.deepEqual(flagged, [{ key: 'fiksi', label: 'Fiksi', got: 2 }]);
  assert.deepEqual(incompleteSubjects([mk('Fiksi', 24)]), []);
});
