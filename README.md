# PerpusKita

PerpusKita adalah aplikasi perpustakaan kampus berbasis web untuk menjelajahi katalog, membaca pratinjau buku, mengajukan peminjaman dan usulan buku, serta menjelajahi perpustakaan virtual 3D. Proyek ini dikembangkan untuk mata kuliah **Pemrograman Front-End** di **Institut Teknologi Tangerang Selatan**.

## Demo

[PerpusKita di Vercel](https://perpuskita.vercel.app/)

## Anggota Kelompok

| Nama | NIM | Tugas |
| --- | --- | --- |
| Andi Taufiq Zuhair Pangeran | 1003250072 | Katalog, pencarian, integrasi API |
| Agung Bagaskara | 1002250058 | Perpustakaan 3D dan peta rak |
| Yusuf Maulana | 1003250028 | Statistik, produk, dan admin |

## Tangkapan Layar

| Halaman | Mobile · 390 × 844 | Desktop · 1366 × 768 |
| --- | --- | --- |
| Beranda | <img src="docs/screenshots/home-mobile-390x844.png" alt="Beranda mobile" width="160"> | <img src="docs/screenshots/home-desktop-1366x768.png" alt="Beranda desktop" width="360"> |
| Katalog | <img src="docs/screenshots/catalog-mobile-390x844.png" alt="Katalog mobile" width="160"> | <img src="docs/screenshots/catalog-desktop-1366x768.png" alt="Katalog desktop" width="360"> |
| Perpustakaan 3D | <img src="docs/screenshots/library-3d-mobile-390x844.png" alt="Perpustakaan 3D mobile" width="160"> | <img src="docs/screenshots/library-3d-desktop-1366x768.png" alt="Perpustakaan 3D desktop" width="360"> |
| Dashboard User | <img src="docs/screenshots/user-dashboard-390x844-mock.png" alt="Dashboard User mobile" width="160"> | <img src="docs/screenshots/user-dashboard-1366x768-mock.png" alt="Dashboard User desktop" width="360"> |
| Dashboard Admin | <img src="docs/screenshots/admin-dashboard-390x844-mock.png" alt="Dashboard Admin mobile" width="160"> | <img src="docs/screenshots/admin-dashboard-1366x768-mock.png" alt="Dashboard Admin desktop" width="360"> |

Halaman publik menggunakan tangkapan aplikasi lokal. Dashboard User dan Admin menggunakan data contoh dari fixture lokal. Lihat [daftar screenshot](docs/screenshots/SCREENSHOT-MANIFEST.md) dan [ringkasan hasil UI/UX](docs/UI-UX-RESULTS.md).

## Fitur

- Katalog Open Library dengan pencarian judul dan penulis serta filter kategori.
- Detail buku, lokasi rak, rating, dan pembaca dengan navigasi halaman.
- Perpustakaan 3D dengan navigasi kamera, pencarian rak, dan kontrol sentuh.
- Statistik katalog dan halaman Tentang.
- Login dan pendaftaran, dashboard User dan Admin, serta formulir usulan dan pengajuan pinjaman.

## Teknologi

React 18, Vite 6, CSS, Three.js, Open Library API, dan Supabase JavaScript SDK.

## Menjalankan secara lokal

Gunakan Node.js 22 dan npm.

```bash
npm ci
npm run dev
```

Buka alamat lokal yang ditampilkan Vite. Untuk mengaktifkan integrasi Supabase, salin `.env.example` menjadi `.env` dan isi konfigurasi publik proyek Supabase. Jangan memasukkan kredensial privat ke frontend atau repository.

## Pengujian dan build

```bash
node --test tests/*.test.js
npm run build
npm run preview
```

Fixture dashboard lokal dapat dijalankan dengan `npm run dev -- --config tests/vite.ui-fixtures.config.js`, lalu buka `/tests/dashboard-fixture.html?role=admin` atau `?role=user`. Fixture menggunakan data contoh tanpa koneksi backend.

## Batasan

Checkout pembelian belum diaktifkan. Sebagian data antarmuka, termasuk ulasan, diskusi, dan preferensi, masih menggunakan penyimpanan lokal browser. Fitur yang bergantung pada Supabase mengikuti konfigurasi backend proyek.

## Struktur utama

- `src/` — halaman, komponen, konteks, layanan API, dan utilitas.
- `public/` — aset statis aplikasi.
- `tests/` — pengujian unit dan fixture antarmuka.
- `supabase/` — berkas SQL proyek.
- `docs/screenshots/` — tangkapan layar dokumentasi.
