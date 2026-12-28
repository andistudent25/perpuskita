// ============================================================
// services/api.js — semua komunikasi ke API dikumpulkan di sini.
// Komponen/halaman tidak memanggil fetch langsung, supaya kalau
// alamat API berubah cukup ubah satu file ini. (Materi M11)
// ============================================================

// Base URL dibaca dari environment variable (file .env).
// Kalau tidak ada, pakai alamat bawaan Open Library.
import { withRequestTimeout } from '../utils/requestTimeout.js';
import * as db from './db.js';

const BASE_URL =
  import.meta.env.VITE_OPENLIBRARY_BASE_URL || 'https://openlibrary.org';

// Fungsi bantu: fetch JSON + lempar error kalau status bukan 2xx,
// supaya halaman bisa menampilkan ErrorState dengan tombol retry.
async function fetchJson(url, options) {
  return withRequestTimeout(async (signal) => {
    const res = await fetch(url, { ...options, signal });
    if (!res.ok) {
      throw Object.assign(new Error(`Server menjawab ${res.status} ${res.statusText}`), { status: res.status });
    }
    return res.json();
  }, { signal: options?.signal });
}

// Normalisasi satu dokumen buku dari Open Library menjadi bentuk
// sederhana yang dipakai komponen: id, judul, penulis, tahun, sampul.
function normalizeBook(doc) {
  return {
    id: doc.key, // contoh: "/works/OL82563W"
    title: doc.title || 'Tanpa Judul',
    authors: doc.author_name || [],
    year: doc.first_publish_year || null,
    coverId: doc.cover_i || null,
    subjects: (doc.subject || []).slice(0, 4),
    rankingSubjects: doc.subject || [],
    pages: doc.number_of_pages_median || null,
    language: (doc.language || [])[0] || null,
  };
}

// Cari buku berdasarkan kata kunci. Mengembalikan daftar buku.
export async function searchBooks(query, limit = 24, { signal } = {}) {
  const url = `${BASE_URL}/search.json?q=${encodeURIComponent(query)}&limit=${limit}&fields=key,title,author_name,first_publish_year,cover_i,subject,number_of_pages_median,language`;
  const data = await fetchJson(url, { signal });
  return (data.docs || []).map(normalizeBook);
}

// Ambil buku berdasarkan kategori/subjek, contoh: "programming".
// Endpoint subjek bentuk datanya sedikit berbeda (works, bukan docs),
// jadi dinormalisasi di sini juga.
export async function fetchBooksBySubject(subject, limit = 24, { signal } = {}) {
  const url = `${BASE_URL}/subjects/${subject}.json?limit=${limit}`;
  const data = await fetchJson(url, { signal });
  return (data.works || []).map((work) =>
    normalizeBook({
      key: work.key,
      title: work.title,
      author_name: (work.authors || []).map((a) => a.name),
      first_publish_year: work.first_publish_year,
      cover_i: work.cover_id,
      subject: work.subject || [],
    }),
  );
}

// Ambil detail satu buku: deskripsi, subjek, dan tautan.
// id berbentuk "/works/OL82563W".
export async function fetchBookDetail(id, { signal } = {}) {
  const data = await fetchJson(`${BASE_URL}${id}.json`, { signal });
  const description =
    typeof data.description === 'string'
      ? data.description
      : data.description?.value || null;
  const authorKeys = (data.authors || [])
    .map(entry => entry.author?.key || entry.key)
    .filter(key => /^\/authors\/OL\d+A$/.test(key))
    .slice(0, 4);
  const authorResults = await Promise.allSettled(
    authorKeys.map(key => fetchJson(`${BASE_URL}${key}.json`, { signal })),
  );
  return {
    id,
    title: data.title || 'Tanpa Judul',
    description,
    authors: authorResults.filter(result => result.status === 'fulfilled')
      .map(result => result.value.name).filter(Boolean),
    subjects: (data.subjects || []).slice(0, 10),
    coverId: (data.covers || [])[0] || null,
    firstPublishDate: data.first_publish_date || null,
  };
}

// URL gambar sampul dari Open Library Covers.
// size: S (kecil), M (sedang), L (besar).
export function coverUrl(coverId, size = 'M') {
  if (!coverId) return null;
  return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg`;
}

// Operasi tulis diteruskan ke lapisan database (services/db.js).
// postForm dipertahankan hanya sebagai kompatibilitas pemanggil lama;
// tidak ada lagi RPC create_loan dan tidak ada checkout yang diblokir.
export async function postForm(payload) {
  if (payload?.type === "usulan-buku") {
    const row = await db.createProposal({
      title: payload.judul, author: payload.penulis, publisher: payload.penerbit,
      year: payload.tahun, reason: payload.alasan, proposer: payload.namaPengusul,
    });
    return { id: row.id };
  }
  if (payload?.type === "peminjaman") {
    const loan = await db.createLoan({
      nama: payload.nama, nim: payload.nim,
      books: (payload.buku || []).map((b) => ({ id: b.id, title: b.judul || b.title, authors: b.authors || [] })),
      loanDays: payload.hari,
    });
    return { id: loan.id, loan };
  }
  if (payload?.type === "pembelian-buku") {
    const order = await db.createOrder({
      buyerName: payload.nama, email: payload.email, items: payload.items || [],
    });
    return { id: order.id, order };
  }
  throw new Error("Jenis operasi tidak didukung.");
}
