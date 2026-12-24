// ============================================================
// services/reviews.js — bintang rating & ulasan buku.
// Rating awal deterministik dari id buku; ulasan pengguna yang
// sudah login tersimpan lokal (nanti pindah ke database).
// ============================================================
import { readJson, writeJson } from './store.js';

export const REVIEWS_KEY = 'perpuskita-reviews';

function hashId(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

// Rating dasar 3.6–5.0 dan jumlah ulasan awal, stabil per buku.
export function baseRating(book) {
  const h = hashId(book.id || book.title);
  return { rating: 3.6 + (h % 15) / 10, count: 12 + (h % 240) };
}

export function getReviews(bookId) {
  return readJson(REVIEWS_KEY, []).filter((r) => r.bookId === bookId);
}

export function bookRating(book) {
  const base = baseRating(book);
  const mine = getReviews(book.id);
  const total = base.rating * base.count + mine.reduce((s, r) => s + r.stars, 0);
  const count = base.count + mine.length;
  return { rating: total / count, count };
}

export function addReview(book, user, stars, comment) {
  const all = readJson(REVIEWS_KEY, []);
  const review = {
    id: Date.now(), bookId: book.id, title: book.title,
    name: user.name, email: user.email, stars,
    comment: comment.trim(), at: new Date().toISOString(),
  };
  writeJson(REVIEWS_KEY, [review, ...all]);
  return review;
}
