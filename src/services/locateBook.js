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

export function findLocateBook(books, query) {
  return (books || []).find((book) => bookMatchesLocate(book, query)) || null;
}
