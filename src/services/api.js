// ============================================================
// services/api.js — semua komunikasi ke API dikumpulkan di sini.
// Komponen/halaman tidak memanggil fetch langsung, supaya kalau
// alamat API berubah cukup ubah satu file ini. (Materi M11)
// ============================================================

// Base URL dibaca dari environment variable (file .env).
// Kalau tidak ada, pakai alamat bawaan Open Library.
const BASE_URL =
  import.meta.env.VITE_OPENLIBRARY_BASE_URL || 'https://openlibrary.org';

// Open Library hanya menyediakan GET (read-only), jadi form POST
// (usulan buku & peminjaman) dikirim ke JSONPlaceholder sebagai
// simulasi backend. Di dunia nyata ini diganti API perpustakaan sendiri.
const POST_URL =
  import.meta.env.VITE_POST_API_URL ||
  'https://jsonplaceholder.typicode.com/posts';

// Fungsi bantu: fetch JSON + lempar error kalau status bukan 2xx,
// supaya halaman bisa menampilkan ErrorState dengan tombol retry.
async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Server menjawab ${res.status} ${res.statusText}`);
  }
  return res.json();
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
    pages: doc.number_of_pages_median || null,
    language: (doc.language || [])[0] || null,
  };
}

// Cari buku berdasarkan kata kunci. Mengembalikan daftar buku.
export async function searchBooks(query, limit = 24) {
  const url = `${BASE_URL}/search.json?q=${encodeURIComponent(query)}&limit=${limit}`;
  const data = await fetchJson(url);
  return (data.docs || []).map(normalizeBook);
}

// Ambil buku berdasarkan kategori/subjek, contoh: "programming".
// Endpoint subjek bentuk datanya sedikit berbeda (works, bukan docs),
// jadi dinormalisasi di sini juga.
export async function fetchBooksBySubject(subject, limit = 24) {
  const url = `${BASE_URL}/subjects/${subject}.json?limit=${limit}`;
  const data = await fetchJson(url);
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
export async function fetchBookDetail(id) {
  const data = await fetchJson(`${BASE_URL}${id}.json`);
  const description =
    typeof data.description === 'string'
      ? data.description
      : data.description?.value || null;
  return {
    id,
    title: data.title || 'Tanpa Judul',
    description,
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

// Kirim data form dengan POST (usulan buku / peminjaman).
// Mengembalikan respons server (termasuk id baru) sebagai bukti terkirim.
export async function postForm(payload) {
  const res = await fetch(POST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Gagal mengirim: server menjawab ${res.status}`);
  }
  return res.json();
}
