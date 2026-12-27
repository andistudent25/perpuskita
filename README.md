# PerpusKita

PerpusKita adalah aplikasi perpustakaan kampus berbasis web untuk menjelajahi katalog, membaca pratinjau buku, dan mengajukan peminjaman atau usulan buku. Proyek ini dikembangkan dalam konteks mata kuliah Pemrograman Frontend di Institut Teknologi Tangerang Selatan.

## Demo

[PerpusKita di Vercel](https://perpuskita.vercel.app/) menampilkan versi yang telah dideploy. Perbaikan UI lokal pada tangkapan di bawah belum dideploy.

## Tangkapan layar

| Halaman | Mobile · 390 × 844 | Desktop · 1366 × 768 |
| --- | --- | --- |
| Beranda | ![Beranda mobile](docs/screenshots/home-mobile-390x844.png) | ![Beranda desktop](docs/screenshots/home-desktop-1366x768.png) |
| Katalog | ![Katalog mobile](docs/screenshots/catalog-mobile-390x844.png) | ![Katalog desktop](docs/screenshots/catalog-desktop-1366x768.png) |
| Detail buku | ![Detail mobile](docs/screenshots/book-detail-mobile-390x844.png) | ![Detail desktop](docs/screenshots/book-detail-desktop-1366x768.png) |
| Pembaca buku | ![Pembaca mobile](docs/screenshots/book-reader-mobile-390x844.png) | ![Pembaca desktop](docs/screenshots/book-reader-desktop-1366x768.png) |
| Perpustakaan 3D | ![Perpustakaan 3D mobile](docs/screenshots/library-3d-mobile-390x844.png) | ![Perpustakaan 3D desktop](docs/screenshots/library-3d-desktop-1366x768.png) |

Gambar diambil dari preview aplikasi lokal tanpa akun masuk. Rincian pengambilan tersedia di [manifest screenshot](docs/screenshots/SCREENSHOT-MANIFEST.md).

### Dashboard User

Ringkasan dan menu menyediakan akses ke pinjaman, usulan, buku, pesanan, favorit, profil, dan pengaturan akun. Tangkapan berikut menggunakan data contoh lokal.

| Mobile | Desktop |
| --- | --- |
| ![Dashboard User mobile](docs/screenshots/user-dashboard-390x844-mock.png) | ![Dashboard User desktop](docs/screenshots/user-dashboard-1366x768-mock.png) |

### Dashboard Admin

Dashboard menyediakan menu koleksi, pinjaman, pesanan, usulan, pengguna, kategori, statistik, dan pengaturan. Menu Admin dapat dibuka pada layar kecil. Tangkapan menggunakan data contoh lokal.

| Mobile | Desktop |
| --- | --- |
| ![Dashboard Admin mobile](docs/screenshots/admin-dashboard-390x844-mock.png) | ![Dashboard Admin desktop](docs/screenshots/admin-dashboard-1366x768-mock.png) |
| ![Pengaturan Admin mobile](docs/screenshots/admin-settings-390x844-mock.png) | ![Pengaturan Admin desktop](docs/screenshots/admin-settings-1366x768-mock.png) |

## Fitur

- Katalog Open Library dengan pencarian judul atau penulis, kategori, dan filter harga.
- Detail buku, lokasi rak, rating, serta pembaca dengan halaman yang dapat dibalik.
- Perpustakaan 3D dengan navigasi kamera, pencarian rak, dan kontrol sentuh.
- Statistik katalog serta halaman Tentang.
- Antarmuka masuk dan daftar, dashboard pengguna dan admin, formulir usulan serta alur pengajuan pinjaman.

## Batasan

Checkout pembelian belum diaktifkan karena total transaksi perlu dihitung dan divalidasi di server. Sebagian data antarmuka, termasuk ulasan, diskusi, dan preferensi, masih menggunakan penyimpanan lokal browser. Ketersediaan fitur yang bergantung pada Supabase mengikuti konfigurasi proyek backend. Persistensi dan kebijakan backend produksi belum diverifikasi dalam dokumentasi ini.

## Teknologi

React 18, Vite 6, CSS, Three.js, Open Library API, dan Supabase JavaScript SDK. Three.js dimuat melalui halaman perpustakaan 3D.

## Menjalankan secara lokal

Gunakan Node.js 22 dan npm.

```bash
npm ci
npm run dev
```

Buka alamat lokal yang ditampilkan Vite. Untuk memakai integrasi Supabase, salin `.env.example` menjadi `.env` lalu isi konfigurasi publik proyek Supabase Anda. Jangan gunakan kredensial privat di frontend. Tanpa konfigurasi tersebut, fitur yang memerlukan backend tidak tersedia.

## Pengujian dan build

```bash
node --test tests/*.test.js
npm run build
npm run preview
```

Fixture dashboard lokal dapat dijalankan dengan `npm run dev -- --config tests/vite.ui-fixtures.config.js`, lalu buka `/tests/dashboard-fixture.html?role=admin` atau `?role=user`. Fixture memakai data contoh tanpa koneksi backend.

Preview menyajikan hasil build lokal. Pengujian unit menggunakan data uji dan mock. Pengujian yang menulis ke backend memerlukan lingkungan staging terisolasi.

## Struktur utama

- `src/` — halaman, komponen, konteks, layanan API, dan utilitas.
- `public/` — aset statis aplikasi.
- `tests/` — pengujian unit dan fixture antarmuka.
- `supabase/` — berkas skema dan konfigurasi SQL proyek.
- `docs/screenshots/` — tangkapan layar untuk dokumentasi publik.
