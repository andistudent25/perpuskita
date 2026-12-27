// ============================================================
// services/api.js — semua komunikasi ke API dikumpulkan di sini.
// Komponen/halaman tidak memanggil fetch langsung, supaya kalau
// alamat API berubah cukup ubah satu file ini. (Materi M11)
// ============================================================

// Base URL dibaca dari environment variable (file .env).
// Kalau tidak ada, pakai alamat bawaan Open Library.
import { withRequestTimeout } from '../utils/requestTimeout.js';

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

// Write operations go only to the configured Supabase project. Never send
// transactions to JSONPlaceholder or report a simulated response as success.
export async function postForm(payload) {
  const { supabase } = await import('./supabase.js');
  if (!supabase) throw new Error('Supabase belum dikonfigurasi. Pengiriman data dinonaktifkan.');

  if (payload?.type === 'usulan-buku') {
    const title = String(payload.judul || '').trim();
    const author = String(payload.penulis || '').trim();
    const proposer = String(payload.namaPengusul || '').trim();
    const reason = String(payload.alasan || '').trim();
    if (!title || title.length > 200 || !author || author.length > 160 || !proposer || proposer.length > 100) {
      throw new Error('Data usulan tidak valid atau melebihi batas panjang.');
    }
    const { data: authData } = await supabase.auth.getUser(); if (!authData.user) throw new Error('Masuk terlebih dahulu untuk mengusulkan buku.'); const { data, error } = await supabase.from('proposals').insert({ proposed_by: authData.user.id,
      title, author, publisher: String(payload.penerbit || '').trim().slice(0, 160),
      proposer, reason: reason.slice(0, 2000), status: 'menunggu',
    }).select('id').single();
    if (error) throw new Error(`Usulan gagal dikirim: ${error.message}`);
    return { id: data.id };
  }

  if (payload?.type === 'peminjaman') {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) throw new Error('Masuk terlebih dahulu untuk mengajukan peminjaman.');
    const books = Array.isArray(payload.buku) ? payload.buku.slice(0, 10).map((book) => ({
      id: String(book.id || '').slice(0, 160), title: String(book.judul || '').slice(0, 200),
    })) : [];
    const { data, error } = await supabase.rpc('create_loan', {
      p_name: String(payload.nama || '').trim().slice(0, 100),
      p_nim: String(payload.nim || '').trim().slice(0, 40),
      p_books: books,
    });
    if (error) throw new Error(`Peminjaman belum dapat disimpan: ${error.message}`);
    return { id: data };
  }

  if (payload?.type === 'pembelian-buku') {
    // Checkout is deliberately blocked until a server-side catalog and price
    // calculation exist. A browser-supplied total is never trusted as payment data.
    throw new Error('Checkout belum diaktifkan: harga dan total transaksi harus dihitung serta divalidasi di server.');
  }
  throw new Error('Jenis operasi tidak didukung.');
}
