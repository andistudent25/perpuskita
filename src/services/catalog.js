// services/catalog.js — SATU sumber katalog + hitungan buku
// untuk Produk, Statistik publik, dan dashboard admin.
// Subjek Open Library yang gagal/kurang dicoba ulang 2x dengan
// backoff 800ms lalu 1600ms, hasil terbanyak dipakai. Katalog
// lengkap di-cache localStorage (kunci versi + tanggal, hanya
// katalog publik OL, bukan data user) supaya kunjungan berikut
// tidak mulai dari sebagian.
import { fetchBooksBySubject, searchBooks } from './api.js';
import { fetchPostedBooks, fetchOverrides } from './db.js';
import {
  countCatalog, incompleteSubjects, mergeCatalogResults,
  isCompleteCatalog, parseCatalogCache, mergeSubjectBooks,
} from './catalogCounts.js';

export {
  countCatalog, incompleteSubjects, normCatalogText,
  mergeCatalogResults, isCompleteCatalog, parseCatalogCache,
  mergeSubjectBooks, categoryTableRows, canonicalCategoryLabel,
} from './catalogCounts.js';

export const CATALOG_CATEGORIES = [
  { key: 'programming', label: 'Pemrograman' },
  { key: 'science', label: 'Sains' },
  { key: 'history', label: 'Sejarah' },
  { key: 'fiction', label: 'Fiksi' },
  { key: 'business', label: 'Bisnis' },
  { key: 'art', label: 'Seni' },
];

async function fetchSubject(category) {
  // Endpoint subjek kadang pulang kurang dari 24 (Fiksi 11,
  // Bisnis 23, Seni 21 saat audit online). Bila kurang, lengkapi
  // dari search API subjek yang sama lalu gabung dedupe sampai
  // 24; retry backoff di pemanggil tetap jalan bila masih kurang.
  let rows = [];
  try {
    rows = category.key === 'science'
      ? await searchBooks('subject:science', 24)
      : await fetchBooksBySubject(category.key, 24);
  } catch (error) {
    if (category.key === 'science') throw error;
    rows = [];
  }
  if (rows.length < 24) {
    try {
      const fallback = await searchBooks(`subject:${category.key}`, 48);
      rows = mergeSubjectBooks(rows, fallback, 24);
    } catch { /* hasil utama tetap dipakai, retry pemanggil */ }
  }
  return { ...category, books: rows };
}

let sharedPromise = null;
const CACHE_KEY = 'perpuskita-catalog-v1';
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function readCache() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    return parseCatalogCache(localStorage.getItem(CACHE_KEY), today);
  } catch { return null; }
}

function writeCache(results) {
  try {
    if (!isCompleteCatalog(results, CATALOG_CATEGORIES)) return;
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      date: new Date().toISOString().slice(0, 10),
      results,
    }));
  } catch { /* cache penuh/diblokir: katalog tetap jalan */ }
}

async function fetchSubjectWithRetry(category, cached) {
  let best = cached || null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (best && best.books.length >= 24) break;
    if (attempt > 0) await wait(attempt === 1 ? 800 : 1600);
    try {
      const rows = await fetchSubject(category);
      if (!best || rows.books.length > best.books.length) best = rows;
    } catch { /* coba lagi dengan backoff */ }
  }
  if (!best) throw new Error(`Subjek ${category.label} belum dapat dimuat`);
  return best;
}

export function fetchSharedCatalog({ force = false } = {}) {
  if (sharedPromise && !force) return sharedPromise;
  sharedPromise = (async () => {
    const cached = readCache() || [];
    const cachedByKey = new Map(cached.map((r) => [r.key, r]));
    const settled = await Promise.allSettled(CATALOG_CATEGORIES.map(
      (category) => fetchSubjectWithRetry(category, cachedByKey.get(category.key)),
    ));
    const [postedSettled, overridesSettled] = await Promise.allSettled([
      fetchPostedBooks(),
      fetchOverrides(),
    ]);
    const results = mergeCatalogResults(
      settled.filter((r) => r.status === 'fulfilled').map((r) => r.value),
      cached,
    );
    writeCache(results);
    const unavailable = CATALOG_CATEGORIES.filter(
      (category) => !results.some((r) => r.key === category.key),
    );
    const posted = postedSettled.status === 'fulfilled' ? postedSettled.value : [];
    const overrides = overridesSettled.status === 'fulfilled'
      ? (overridesSettled.value || {})
      : {};
    const catalogRows = results.flatMap((result) => (
      result.books.map((book) => ({ ...book, category: result.label }))
    ));
    const counts = countCatalog({ posted, catalogRows, overrides });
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
  sharedPromise.catch(() => { sharedPromise = null; });
  const thisPromise = sharedPromise;
  thisPromise.then((shared) => {
    if (shared.unavailable.length || shared.incomplete.length || shared.dbUnavailable) {
      if (sharedPromise === thisPromise) sharedPromise = null;
    }
  }).catch(() => {});
  return sharedPromise;
}
