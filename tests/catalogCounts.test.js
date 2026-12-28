import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countCatalog, incompleteSubjects, mergeCatalogResults,
  isCompleteCatalog, parseCatalogCache, categoryTableRows,
  mergeSubjectBooks,
} from '../src/services/catalogCounts.js';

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
  assert.equal(counts.counts['Koleksi Umum'], 1); // 'Koleksi Baru' nama rak terlipat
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
    { label: 'Koleksi Umum', value: 1 },
  ] };
  const flagged = incompleteSubjects([mk('Pemrograman', 24), mk('Fiksi', 24)], counts);
  assert.deepEqual(flagged, [{ key: 'fiksi', label: 'Fiksi', got: 2 }]);
  assert.deepEqual(incompleteSubjects([mk('Fiksi', 24)]), []);
});

test('cache katalog lengkap + merge hasil terbanyak', () => {
  const cats = [{ key: 'fiction', label: 'Fiksi' }, { key: 'business', label: 'Bisnis' }];
  const full = cats.map((c) => ({ ...c, books: Array.from({ length: 24 }, (_, i) => ({ id: i })) }));
  assert.equal(isCompleteCatalog(full, cats), true);
  assert.equal(isCompleteCatalog(full.slice(0, 1), cats), false);
  const partial = [{ key: 'fiction', label: 'Fiksi', books: [{ id: 1 }] }];
  const merged = mergeCatalogResults(partial, full);
  assert.equal(merged.find((r) => r.key === 'fiction').books.length, 24);
  const raw = JSON.stringify({ date: '2026-12-27', results: full });
  assert.equal(parseCatalogCache(raw, '2026-12-27').length, 2);
  assert.equal(parseCatalogCache(raw, '2026-12-28'), null);
  assert.equal(parseCatalogCache('rusak', '2026-12-27'), null);
});
test('buku DB posted tanpa kategori terhitung Koleksi Umum', () => {
  const counts = countCatalog({ posted: [
    { id: 'db-1', title: 'AUDIT-LOCAL-20261227 Buku', authors: ['Tim Audit'], category: '' },
    { id: 'db-2', title: 'Buku Umum', authors: ['A'], category: 'Umum' },
  ], catalogRows: [], overrides: {} });
  assert.equal(counts.counts['Koleksi Umum'], 2);
  assert.equal(counts.countsByNorm['koleksi umum'], 2);
});

test('tabel kategori admin: subjek + Koleksi Umum dari countCatalog', () => {
  const posted = [
    { id: 'db-1', title: 'AUDIT-LOCAL-20261227 Buku', authors: ['Tim Audit'], category: 'Koleksi Baru' },
    { id: 'db-2', title: 'Buku Sastra', authors: ['A'], category: 'Sastra' },
  ];
  const catalogRows = [
    { id: '/works/1', title: 'Clean Code', authors: ['Robert Martin'], category: 'Pemrograman' },
    { id: '/works/2', title: 'Novel X', authors: ['B'], category: 'Fiksi' },
    { id: '/works/3', title: 'Bisnis X', authors: ['C'], category: 'Bisnis' },
    { id: '/works/4', title: 'Seni X', authors: ['D'], category: 'Seni' },
  ];
  const counts = countCatalog({ posted, catalogRows, overrides: {} });
  const rows = categoryTableRows(
    counts,
    ['Pemrograman', 'Sains', 'Sejarah', 'Fiksi', 'Bisnis', 'Seni'],
    [{ name: 'Koleksi Umum' }, { name: 'Sastra' }, { name: 'Pemrograman' }],
  );
  assert.deepEqual(rows.map((r) => r.label),
    ['Pemrograman', 'Sains', 'Sejarah', 'Fiksi', 'Bisnis', 'Seni', 'Koleksi Umum']);
  assert.equal(rows.find((r) => r.label === 'Koleksi Umum').value, 1);
  assert.equal(rows.find((r) => r.label === 'Koleksi Umum').dbCategory.name, 'Koleksi Umum');
  assert.equal(rows.find((r) => r.label === 'Fiksi').value, 2); // Sastra terlipat
  assert.equal(rows.find((r) => r.label === 'Bisnis').dbCategory, null);
  assert.equal(rows.some((r) => r.label === 'Sastra'), false);
});

test('mergeSubjectBooks melengkapi subjek kurang dari fallback search', () => {
  const primary = Array.from({ length: 11 }, (_, i) => (
    { id: `/works/F${i}`, title: `Fiksi ${i}`, authors: ['A'] }
  ));
  const fallback = [
    { id: '/works/F0', title: 'Fiksi 0', authors: ['A'] },
    ...Array.from({ length: 20 }, (_, i) => (
      { id: `/works/G${i}`, title: `Cadangan ${i}`, authors: ['B'] }
    )),
    { title: 'Tanpa ID', authors: ['C'] },
    { title: 'Tanpa ID', authors: ['C'] },
  ];
  const merged = mergeSubjectBooks(primary, fallback, 24);
  assert.equal(merged.length, 24);
  assert.equal(merged[0].id, '/works/F0');
  assert.equal(new Set(merged.map((b) => b.id)).size, 24);
  assert.equal(mergeSubjectBooks(primary, [], 24).length, 11);
});
