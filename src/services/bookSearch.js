// ============================================================
// services/bookSearch.js — logika murni pencarian Produk.
// Semua token kata kunci WAJIB ada (AND) dalam satu field:
// judul saja atau penulis saja, tidak terbagi antar-field;
// hasil Open Library yang longgar (OR) disaring di sini.
// Judul persis selalu diutamakan saat sortir Relevan.
// ============================================================

export function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function searchTokens(keyword) {
  const norm = normalizeSearchText(keyword);
  return norm ? norm.split(' ') : [];
}

function fieldWords(values) {
  return new Set(
    normalizeSearchText(values.filter(Boolean).join(' ')).split(' ').filter(Boolean),
  );
}

export function matchesBookSearch(book, keyword, overrideTitle) {
  const tokens = searchTokens(keyword);
  if (!tokens.length) return true;
  // Semua token wajib kata utuh dalam SATU field yang sama:
  // seluruhnya di judul SAJA atau seluruhnya di penulis SAJA.
  // Token yang terbagi antar-field (mis. "audit" di judul +
  // "local" di penulis) TIDAK cocok — itulah yang membuat
  // pencarian AUDIT-LOCAL menarik 9 buku lain. Kata utuh juga:
  // "audit" tidak cocok "auditing", "local" bukan "locality".
  const titleWords = fieldWords([overrideTitle || '', book?.title || '']);
  const authorWords = fieldWords([...(book?.authors || []), book?.author || '']);
  return tokens.every((token) => titleWords.has(token))
    || tokens.every((token) => authorWords.has(token));
}

// Skor relevansi: judul persis > judul diawali frasa > judul
// memuat frasa > semua token di judul > token di penulis.
export function bookSearchScore(book, keyword, overrideTitle) {
  const phrase = normalizeSearchText(keyword);
  if (!phrase) return 0;
  const title = normalizeSearchText(overrideTitle || book?.title || '');
  const authors = normalizeSearchText((book?.authors || []).join(' '));
  const tokens = searchTokens(keyword);
  let score = 0;
  if (title === phrase) score += 1000;
  else if (title.startsWith(phrase)) score += 600;
  else if (title.includes(phrase)) score += 400;
  score += tokens.filter((t) => title.includes(t)).length * 40;
  score += tokens.filter((t) => authors.includes(t)).length * 10;
  return score;
}

export function sortBySearchRelevance(books, keyword) {
  // Buku database terbit (posted) yang cocok selalu di depan
  // hasil Open Library, baru skor relevansi judul/penulis.
  const isDb = (book) => (book?.source === 'database' || book?.dbId ? 1 : 0);
  return [...books].sort((a, b) => (
    isDb(b) - isDb(a)
    || bookSearchScore(b, keyword, b.override?.title_override)
    - bookSearchScore(a, keyword, a.override?.title_override)
    || String(a.title || '').localeCompare(String(b.title || ''), 'id')
  ));
}
