# PerpusKita

PerpusKita adalah aplikasi perpustakaan kampus berbasis web untuk menjelajahi katalog, membaca pratinjau buku, mengajukan peminjaman dan usulan buku, serta menjelajahi perpustakaan virtual 3D. Proyek ini dikembangkan untuk mata kuliah **Pemrograman Front-End** di **Institut Teknologi Tangerang Selatan**.

## Demo

[PerpusKita di Vercel](https://perpuskita.vercel.app/)

![Tur Perpustakaan 3D PerpusKita](docs/screenshots/perpuskita-3d-hd.gif)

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

Halaman publik menggunakan tangkapan aplikasi lokal. Dashboard User dan Admin menggunakan data contoh dari fixture lokal.

## Fitur

- Katalog Open Library dengan pencarian judul dan penulis serta filter kategori.
- Detail buku, lokasi rak, rating, dan pembaca dengan navigasi halaman.
- Perpustakaan 3D dengan navigasi kamera, pencarian rak, dan kontrol sentuh.
- Statistik katalog dan halaman Tentang.
- Login dan pendaftaran, dashboard User dan Admin, serta formulir usulan dan pengajuan pinjaman.

## Teknologi

React 18, Vite 6, CSS, Three.js, Open Library API, Supabase JavaScript SDK, Cloudflare Turnstile, dan Vercel.

## API yang Digunakan

### Open Library

Layanan katalog menggunakan alamat dasar Open Library. `src/services/api.js` menyediakan batas hasil bawaan 24 dan dapat menerima alamat dasar dari konfigurasi lokal.

| Metode dan endpoint | Kegunaan |
| --- | --- |
| `GET /search.json?q={query}&limit=24&fields=...` | Mencari buku berdasarkan kata kunci. |
| `GET /subjects/{subjek}.json?limit=24` | Mengambil buku menurut subjek. |
| `GET /works/{id}.json` | Mengambil detail karya, termasuk deskripsi dan subjek. |
| `GET /authors/{id}.json` | Mengambil nama penulis untuk detail buku. |
| `https://covers.openlibrary.org/b/id/{coverId}-M.jpg` | Menampilkan sampul ukuran sedang. |

### Supabase dan Cloudflare Turnstile

Supabase menyediakan autentikasi dan penyimpanan data aplikasi. Alur antarmuka mencakup pendaftaran, masuk, verifikasi OTP 8 digit, reset kata sandi, dan keluar. Cloudflare Turnstile dapat ditampilkan pada formulir autentikasi jika dikonfigurasi.

Skema SQL proyek mendefinisikan `profiles`, `books`, `orders`, `proposals`, `reviews`, `loans`, `catalog_overrides`, `favorites`, `categories`, dan `notifications`. Layanan frontend menggunakan data sesuai fitur yang tersedia. Bucket Storage yang dirujuk adalah `perpuskita-files`. Sebagian fitur, termasuk ulasan dan preferensi, masih menggunakan penyimpanan lokal browser.

## Design System

Tema antarmuka menggunakan mode gelap tetap dengan aksen hijau dan emas. Token mode gelap dari `src/index.css` meliputi

| Token | Nilai | Penggunaan |
| --- | --- | --- |
| `--bg` | `#14171d` | Latar halaman |
| `--surface` | `#1e232d` | Permukaan kartu dan formulir |
| `--text` | `#ece7db` | Teks utama |
| `--muted` | `#9aa3b2` | Teks sekunder |
| `--primary` | `#2fae8f` | Aksi utama |
| `--primary-dark` | `#248a70` | Variasi hijau |
| `--accent` | `#e8a33d` | Aksen emas |
| `--border` | `#333a47` | Batas elemen |
| `--error` | `#f28b82` | Pesan kesalahan |

Antarmuka memakai ikon SVG dan gaya CSS, serta beberapa simbol teks pada kontrol. Tata letak menyesuaikan ponsel, tablet, laptop, dan desktop. Tabel dashboard dapat digeser menyamping pada layar sempit.

## Inventaris Komponen

### Komponen `src/components/`

| Komponen | Fungsi |
| --- | --- |
| `AppDialog` | Dialog aplikasi dengan pengelolaan fokus dan penutupan. |
| `Book3D` | Pembaca buku dengan halaman yang dapat dibalik. |
| `BookCard` | Kartu ringkasan buku. |
| `Bookshelf` | Tampilan rak buku. |
| `CategoryFilter` | Pemilihan kategori katalog. |
| `ErrorBoundary` | Tampilan cadangan saat komponen mengalami error. |
| `Header` | Navigasi utama dan menu responsif. |
| `LibraryMap` | Denah lokasi rak perpustakaan. |
| `LibraryRoom` | Tampilan ruang perpustakaan. |
| `MemberCard` | Kartu anggota digital. |
| `QrLink` | Tautan atau tampilan QR. |
| `RatingPicker` | Pemilihan nilai rating. |
| `Recommendations` | Rekomendasi buku. |
| `ReviewForm` | Formulir ulasan. |
| `SearchBar` | Input pencarian buku. |
| `Stars` | Tampilan rating bintang. |
| `StatusViews` | Tampilan loading, error, dan data kosong. |
| `Toast` | Notifikasi singkat. |

### Halaman `src/pages/`

| Halaman | Fungsi |
| --- | --- |
| `AboutPage` | Informasi proyek dan tim. |
| `AdminDashboard` | Pengelolaan data dan pengaturan admin. |
| `AuthPage` | Masuk, daftar, dan pemulihan akun. |
| `BookDetailPage` | Detail dan informasi buku. |
| `BorrowPage` | Daftar dan formulir pengajuan pinjaman. |
| `CartPage` | Tampilan keranjang dan pesanan. |
| `DashboardPage` | Memilih dashboard sesuai peran. |
| `DetailRoute` | Memuat buku berdasarkan alamat detail. |
| `HomePage` | Beranda aplikasi. |
| `ProductsPage` | Katalog, pencarian, dan filter. |
| `ProposalPage` | Formulir usulan buku. |
| `Room3DPage` | Perpustakaan virtual dengan Three.js. |
| `StatsPage` | Statistik katalog. |
| `UserDashboard` | Ringkasan dan layanan akun pengguna. |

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

## Deploy

Proyek terhubung ke Vercel melalui GitHub. Pada konfigurasi proyek yang menggunakan `main` sebagai Production Branch, push atau merge ke `main` memicu deployment ulang otomatis. Branch lain dapat menghasilkan Preview Deployment.

Gunakan preset Vite, perintah build `npm run build`, dan direktori output `dist`. Nama variabel lingkungan yang digunakan di Vercel meliputi

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_TURNSTILE_SITE_KEY`

Isi nilainya melalui pengaturan proyek Vercel sesuai lingkungan yang dituju. Setelah deployment, periksa status Ready dan buka [demo](https://perpuskita.vercel.app/) untuk memastikan halaman dapat dimuat.

## Batasan

Checkout pembelian belum diaktifkan. Sebagian data antarmuka, termasuk ulasan, diskusi, dan preferensi, masih menggunakan penyimpanan lokal browser. Fitur yang bergantung pada Supabase mengikuti konfigurasi backend proyek.

## Struktur utama

- `src/` — halaman, komponen, konteks, layanan API, dan utilitas.
- `public/` — aset statis aplikasi.
- `tests/` — pengujian unit dan fixture antarmuka.
- `supabase/` — berkas SQL proyek.
- `docs/screenshots/` — tangkapan layar dokumentasi.
