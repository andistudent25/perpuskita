// Pencarian buku di rak 3D: cocok substring ternormalisasi pada
// judul DAN penulis, semua kata query wajib ada (AND). Jadi
// "Knuth" menemukan buku karya Donald E. Knuth walau judulnya
// tidak memuat nama itu, dan "art computer" tetap cocok.
export function normLocateText(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\s+/g, ' ');
}

export function bookMatchesLocate(book, query) {
  const tokens = normLocateText(query).split(' ').filter(Boolean);
  if (!tokens.length || !book) return false;
  const haystack = normLocateText([
    book.title || '',
    ...(book.authors || []),
    book.author || '',
  ].join(' '));
  return tokens.every((token) => haystack.includes(token));
}

export function locateScore(book, query) {
  if (!bookMatchesLocate(book, query)) return -1;
  const q = normLocateText(query);
  const title = normLocateText(book.title || '');
  const authors = normLocateText([...(book.authors || []), book.author || ''].join(' '));
  let score = 0;
  if (title === q) score += 1000;
  else if (title.startsWith(q)) score += 600;
  else if (title.includes(q)) score += 400;
  for (const token of q.split(' ').filter(Boolean)) {
    if (title.split(' ').includes(token)) score += 40;
    else if (title.includes(token)) score += 25;
    if (authors.includes(token)) score += 10;
  }
  return score;
}

export function findLocateBook(books, query) {
  let best = null; let bestScore = -1;
  for (const book of books || []) {
    const score = locateScore(book, query);
    if (score > bestScore) { best = book; bestScore = score; }
  }
  return bestScore >= 0 ? best : null;
}
