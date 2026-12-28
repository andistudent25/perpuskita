// ============================================================
// services/reviews.js — pembungkus ulasan database (db.js).
// TIDAK ada rating karangan: tanpa ulasan asli hasilnya
// { rating: null, count: 0 } dan UI wajib menampilkan
// "Belum ada ulasan", bukan angka. Ekspor lama dipertahankan
// supaya impor ProductsPage/BookDetailPage tidak pecah.
// ============================================================
import {
  fetchReviews as dbFetchReviews,
  fetchAllReviews as dbFetchAllReviews,
  addReview as dbAddReview,
  ratingSummary,
} from './db.js';

export { ratingSummary };
/** @deprecated Ulasan tidak lagi disimpan lokal. */
export const REVIEWS_KEY = 'perpuskita-reviews';

// Cache sesi hasil fetchReviews, supaya getReviews()/bookRating()
// sinkron lama tetap jujur (hanya ulasan yang benar-benar dimuat).
const cache = new Map();

export async function fetchReviews(bookId) {
  const reviews = await dbFetchReviews(bookId);
  cache.set(String(bookId), reviews);
  return reviews;
}
export async function fetchAllReviews(limit) {
  return dbFetchAllReviews(limit);
}
export async function addReview(book, user, stars, comment) {
  const review = await dbAddReview(book, user, stars, comment);
  const key = String(book.id);
  cache.set(key, [review, ...(cache.get(key) || [])]);
  return review;
}

/** @deprecated Sinkron dari cache fetchReviews; kosong bila belum dimuat. */
export function getReviews(bookId) {
  return [...(cache.get(String(bookId)) || [])];
}

/** @deprecated Dulu rating karangan dari hash id; sekarang selalu kosong jujur. */
export function baseRating() {
  return { rating: null, count: 0 };
}

// Rating dari ulasan yang diteruskan pemanggil; tanpa argumen kedua
// memakai cache fetchReviews untuk buku ini. Tanpa ulasan asli:
// { rating: null, count: 0 }.
export function bookRating(book, reviews) {
  const list = Array.isArray(reviews) ? reviews : cache.get(String(book?.id)) || [];
  return ratingSummary(list);
}
