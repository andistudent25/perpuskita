// ============================================================
// services/catalog.js — SATU sumber katalog + hitungan buku
// untuk Statistik publik dan dashboard admin. Sebelumnya dua
// halaman mengambil Open Library sendiri-sendiri sehingga
// total bisa beda (127 vs 145) saat sebagian subjek gagal /
// lambat. Sekarang: satu pengambilan bersama (cache sesi),
// subjek gagal dicoba ulang sekali, hitungan dari fungsi
// yang sama: posted DB didahulukan, lalu OL 6 subjek,
// dedupe judul+penulis pertama, hidden/deleted tidak dihitung.
// ============================================================
import { fetchBooksBySubject, searchBooks } from './api.js';
import { fetchPostedBooks, fetchOverrides } from './db.js';
import { countCatalog, incompleteSubjects } from './catalogCounts.js';

export { countCatalog, incompleteSubjects, normCatalogText } from './catalogCounts.js';

export const CATALOG_CATEGORIES = [
  { key: 'programming', label: 'Pemrograman' },
  { key: 'science', label: 'Sains' },
  { key: 'history', label: 'Sejarah' },
  { key: 'fiction', label: 'Fiksi' },
  { key: 'business', label: 'Bisnis' },
  { key: 'art', label: 'Seni' },
];

// Mapping subjek terverifikasi Open Library 2026-12-27:
// subjects/fiction.json?limit=24 pulang 24 karya (work_count
// 672458), jadi key 'fiction' benar; Fiksi tampil sedikit
// adalah pengambilan sebagian, ditandai incomplete di bawah.
async function fetchSubject(category) {
  const rows = category.key === 'science'
    ? await searchBooks('subject:science', 24)
    : await fetchBooksBySubject(category.key, 24);
  return { ...category, books: rows };
}

let sharedPromise = null;

// Ambil katalog bersama; hasil sukses di-cache selama sesi
// supaya Statistik dan admin melihat angka yang sama persis.
export function fetchSharedCatalog({ force = false } = {}) {
  if (sharedPromise && !force) return sharedPromise;
  sharedPromise = (async () => {
    const first = await Promise.allSettled(CATALOG_CATEGORIES.map(fetchSubject));
    // Subjek yang gagal ATAU pulang kurang dari 24 buku dicoba
    // ulang sekali (ambil hasil terbanyak) sebelum dinyatakan
    // tidak tersedia/belum lengkap, supaya total tidak kurang
    // diam-diam (kasus publik 127 vs admin 145).
    const settled = await Promise.all(first.map(async (result, i) => {
      const enough = result.status === 'fulfilled' && result.value.books.length >= 24;
      if (enough) return result;
      try {
        const retry = await fetchSubject(CATALOG_CATEGORIES[i]);
        if (result.status === 'fulfilled' && result.value.books.length >= retry.books.length) {
          return result;
        }
        return { status: 'fulfilled', value: retry };
      } catch (reason) {
        return result.status === 'fulfilled' ? result : { status: 'rejected', reason };
      }
    }));
    const [postedSettled, overridesSettled] = await Promise.allSettled([
      fetchPostedBooks(),
      fetchOverrides(),
    ]);
    const results = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const unavailable = CATALOG_CATEGORIES.filter((_, i) => settled[i].status === 'rejected');
    // Subjek yang tetap pulang <24 buku: angka sementara, wajib
    // diperingatkan di Statistik publik dan admin dengan definisi
    // hitung yang sama (total = posted + OL dedupe = jumlah
    // per-kategori dari katalog yang sama).
    const posted = postedSettled.status === 'fulfilled' ? postedSettled.value : [];
    const overrides = overridesSettled.status === 'fulfilled'
      ? (overridesSettled.value || {})
      : {};
    const catalogRows = results.flatMap((result) => (
      result.books.map((book) => ({ ...book, category: result.label }))
    ));
    const counts = countCatalog({ posted, catalogRows, overrides });
    // Gabung mentah <24 + per-kategori akhir <24 supaya flag
    // sampai ke UI walau dedupe/hidden yang menurunkan angka.
    const incomplete = incompleteSubjects(results, counts);
    return {
      results,
      unavailable,
      incomplete,
      posted,
      overrides,
      dbUnavailable: postedSettled.status === 'rejected',
      catalogRows,
      counts,
    };
  })();
  // Kegagalan total tidak di-cache: percobaan berikutnya ambil ulang.
  sharedPromise.catch(() => { sharedPromise = null; });
  // Hasil belum lengkap juga tidak dipertahankan di cache sesi:
  // pemanggil bersamaan tetap berbagi promise ini, tetapi mount
  // berikutnya mengambil ulang dan peringatannya selalu segar.
  const thisPromise = sharedPromise;
  thisPromise.then((shared) => {
    if (shared.unavailable.length || shared.incomplete.length || shared.dbUnavailable) {
      if (sharedPromise === thisPromise) sharedPromise = null;
    }
  }).catch(() => {});
  return sharedPromise;
}
