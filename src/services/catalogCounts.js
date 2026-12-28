// Hitungan katalog murni bersama Statistik publik + admin.
export function normCatalogText(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

// Hitungan murni bersama. posted = buku DB status posted,
// catalogRows = buku OL bertanda category label subjeknya.
export function countCatalog({ posted = [], catalogRows = [], overrides = {} } = {}) {
  const seen = new Set();
  const perCategoryMap = new Map();
  const catalog = [];
  let postedCounted = 0;
  let catalogCounted = 0;
  const push = (book, categoryLabel, isDb) => {
    const override = overrides[book.id];
    if (override?.hidden || override?.deleted) return;
    const title = override?.title_override || book.title;
    const key = `${normCatalogText(title)}|${normCatalogText((book.authors || [])[0])}`;
    if (!normCatalogText(title) || seen.has(key)) return;
    seen.add(key);
    const rawLabel = String(categoryLabel || '').trim();
    const label = /^(umum|koleksi umum|koleksi kampus)$/i.test(rawLabel) ? 'Koleksi Umum' : (rawLabel || 'Koleksi Umum');
    const catKey = normCatalogText(label);
    if (!perCategoryMap.has(catKey)) perCategoryMap.set(catKey, { label, value: 0 });
    perCategoryMap.get(catKey).value += 1;
    if (isDb) postedCounted += 1; else catalogCounted += 1;
    catalog.push({ ...book, title, categoryLabel: label });
  };
  (posted || []).forEach((book) => push(book, book.category?.trim() || 'Koleksi Umum', true));
  (catalogRows || []).forEach((book) => push(book, book.category || book._category || 'Koleksi Umum', false));
  const perCategory = [...perCategoryMap.values()].filter((row) => row.value > 0);
  return {
    catalog,
    perCategory,
    counts: Object.fromEntries(perCategory.map((r) => [r.label, r.value])),
    countsByNorm: Object.fromEntries(
      [...perCategoryMap.entries()].map(([k, r]) => [k, r.value]),
    ),
    postedCounted,
    catalogCounted,
    total: postedCounted + catalogCounted,
  };
}


// Subjek yang pulang < expected sesudah retry = katalog belum
// lengkap. Dihitung dari results mentah DAN hitungan per-kategori
// akhir (dedupe/hidden bisa menurunkan angka tampil, mis. Fiksi
// tampil 2 padahal total 127): peringatan wajib tampil di
// Statistik publik + admin, bukan hilang di cache/UI.
export function incompleteSubjects(results = [], counts = null, expected = 24) {
  const byLabel = new Map();
  for (const r of results || []) {
    const got = Array.isArray(r?.books) ? r.books.length : 0;
    if (got < expected) {
      byLabel.set(normCatalogText(r.label), { key: r.key, label: r.label, got });
    }
  }
  for (const row of counts?.perCategory || []) {
    if (row.value >= expected) continue;
    const key = normCatalogText(row.label);
    const prev = byLabel.get(key);
    // Hanya kategori subjek katalog yang diperingatkan; kategori
    // koleksi kampus kecil (posted) bukan tanda OL belum lengkap.
    const isSubject = (results || []).some(
      (r) => normCatalogText(r.label) === key,
    );
    if (!isSubject) continue;
    byLabel.set(key, {
      key: prev?.key || key,
      label: row.label,
      got: Math.min(prev?.got ?? row.value, row.value),
    });
  }
  return [...byLabel.values()];
}


// Cache katalog publik Open Library (bukan data user): hanya
// hasil lengkap yang disimpan, kunci versi + tanggal di pemanggil.
export function mergeCatalogResults(primary = [], fallback = []) {
  const byKey = new Map();
  for (const r of fallback || []) if (r?.key) byKey.set(r.key, r);
  for (const r of primary || []) {
    if (!r?.key) continue;
    const prev = byKey.get(r.key);
    if (!prev || (r.books?.length || 0) >= (prev.books?.length || 0)) byKey.set(r.key, r);
  }
  return [...byKey.values()];
}
export function isCompleteCatalog(results = [], categories = [], expected = 24) {
  return categories.every((c) => {
    const r = (results || []).find((x) => x.key === c.key);
    return r && (r.books?.length || 0) >= expected;
  });
}
export function parseCatalogCache(raw, today) {
  try {
    const data = JSON.parse(raw || "null");
    if (!data || data.date !== today || !Array.isArray(data.results)) return null;
    return data.results.filter((r) => r?.key && Array.isArray(r.books));
  } catch { return null; }
}
