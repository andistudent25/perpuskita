# PerpusKita 📚

Katalog buku perpustakaan kampus berbasis web. Mahasiswa dapat mencari buku,
melihat detail, menyusun daftar pinjam, mengajukan peminjaman, dan mengusulkan
buku baru — tanpa harus datang dan mengantre di rak untuk mengecek ketersediaan.

Proyek kelompok mata kuliah Pemrograman Frontend (Tugas 3 + UAS).

## Fitur

- **Katalog buku** dari Open Library API, dikelompokkan per kategori
  (Pemrograman, Sains, Sejarah, Fiksi, Bisnis, Seni).
- **Pencarian** judul/penulis dengan hasil langsung dari API.
- **Detail buku**: sampul besar, penulis, tahun terbit, deskripsi, subjek.
- **Daftar Pinjam** dengan Context API: tambah/hapus buku, badge jumlah di
  header, form peminjaman (nama, NIM, tanggal) dikirim dengan POST.
- **Usulan Buku**: form POST untuk mengusulkan buku baru ke perpustakaan.
- **State data lengkap**: loading (skeleton shimmer), error (dengan tombol
  retry), dan empty state di semua halaman yang mengambil data.
- **Responsive design** mobile-first: 1 kolom (HP) → 2 (tablet) → 3–4
  (desktop), navigasi hamburger di layar kecil.
- **Animasi antarmuka** murni CSS: kartu muncul bergantian (staggered
  fade-up), hover terangkat, badge memantul, toast notifikasi, transisi
  halaman — dan menghormati `prefers-reduced-motion`.
- **Buku 3D yang bisa dibuka** di halaman detail: sampul berputar seperti
  buku nyata (CSS 3D Transform), halaman isi bisa dibalik satu-satu.
- **Rak buku 3D** di beranda: punggung buku berdiri di atas papan rak,
  hover menarik buku keluar, klik membuka detail.
- **Mode gelap** dengan transisi warna halus, tersimpan di localStorage,
  awalnya mengikuti `prefers-color-scheme` sistem operasi.
- **Ruangan perpustakaan 3D** di beranda (dinding, jendela, lantai kayu,
  lampu gantung, parallax mouse) dan **Ruang Baca 3D** Three.js/WebGL:
  putar/zoom ruangan, klik buku untuk mengambilnya dari rak, debu cahaya,
  tur sinematik, bunyi buku & halaman (WebAudio, tanpa file audio).
- **Denah perpustakaan interaktif**: setiap buku punya alamat rak
  (mis. Rak B3 Tingkat 2), jalur animasi dari pintu ke rak tujuan.
- **Kartu anggota digital** 3D + QR peminjaman, **Pinjaman Saya** dengan
  hitung mundur tenggat, perpanjang, dan tandai kembali (localStorage).
- **Rekomendasi** "Karena kamu meminjam…" dan halaman **Statistik**
  koleksi (kategori, dekade, penulis terbanyak) dari data API.
- **PWA** (manifest + service worker + ikon) dan siap deploy Vercel
  (`vercel.json`); QR demo di halaman Tentang.

## Teknologi

- React 18 + Vite 6
- CSS biasa (custom properties, Flexbox, Grid, media query, keyframes)
- Open Library API (data buku) + JSONPlaceholder (simulasi POST)

## Cara Menjalankan

Prasyarat: Node.js 18+ dan npm.

```bash
npm install     # unduh dependensi (sekali saja)
npm run dev     # jalankan dev server -> http://localhost:5173
npm run build   # build produksi ke folder dist/
npm run preview # pratinjau hasil build
```

## Struktur Folder

```
perpuskita/
├── index.html                  # halaman HTML utama
├── package.json
├── vite.config.js
├── .env.example                # contoh environment variable
├── public/
└── src/
    ├── main.jsx                # titik masuk aplikasi
    ├── App.jsx                 # komponen akar + navigasi halaman
    ├── index.css               # seluruh gaya + animasi (mobile-first)
    ├── services/
    │   └── api.js              # semua panggilan API (GET & POST)
    ├── context/
    │   └── BorrowContext.jsx   # state global Daftar Pinjam
    ├── components/
    │   ├── Header.jsx          # navigasi + hamburger + badge
    │   ├── BookCard.jsx        # kartu buku
    │   ├── SearchBar.jsx       # kolom pencarian
    │   ├── CategoryFilter.jsx  # chip filter kategori
    │   ├── StatusViews.jsx     # loading skeleton / error / empty
    │   └── Toast.jsx           # notifikasi kecil
    └── pages/
        ├── HomePage.jsx        # katalog + pencarian + filter
        ├── BookDetailPage.jsx  # detail buku
        ├── BorrowPage.jsx      # daftar pinjam + form peminjaman
        ├── ProposalPage.jsx    # form usulan buku
        └── AboutPage.jsx       # tentang + tim pengembang
```

## API yang Dipakai

| Keperluan | Endpoint | Metode |
| --- | --- | --- |
| Cari buku | `https://openlibrary.org/search.json?q=...&limit=24` | GET |
| Buku per kategori | `https://openlibrary.org/subjects/{subjek}.json?limit=24` | GET |
| Detail buku | `https://openlibrary.org/works/{id}.json` | GET |
| Sampul buku | `https://covers.openlibrary.org/b/id/{coverId}-M.jpg` | GET |
| Form peminjaman & usulan | `https://jsonplaceholder.typicode.com/posts` | POST |

Catatan: Open Library hanya menyediakan GET (read-only), jadi pengiriman form
POST disimulasikan ke JSONPlaceholder. Pada penerapan nyata, endpoint POST
diganti API perpustakaan kampus sendiri. Alamat API dapat diganti lewat file
`.env` (lihat `.env.example`): `VITE_OPENLIBRARY_BASE_URL` dan
`VITE_POST_API_URL`.

## Keputusan Desain

- **Navigasi dengan state**, bukan library routing: cukup untuk lima halaman
  dan menunjukkan penguasaan `useState` + conditional rendering.
- **Semua fetch di `services/api.js`**: komponen tidak tahu alamat API,
  perubahan endpoint cukup di satu file.
- **Context API untuk Daftar Pinjam**: Header, kartu buku, dan halaman
  peminjaman membaca state yang sama tanpa oper props berantai.
- **Animasi murni CSS** tanpa library: ringan, dan setiap animasi bisa
  dijelaskan dari `index.css` (keyframes + transition).
- **Mobile-first**: gaya dasar untuk HP, media query `min-width`
  640/900/1120px menambah kolom dan mengubah navigasi.

## Tim Pengembang

| Nama | NIM | Peran |
| --- | --- | --- |
| Nama Anggota 1 | NIM | Frontend — halaman katalog & pencarian |
| Nama Anggota 2 | NIM | Frontend — detail buku & daftar pinjam |
| Nama Anggota 3 | NIM | Integrasi API & dokumentasi |

## Tangkapan Layar

Tambahkan screenshot tampilan mobile dan desktop di sini sebagai bukti
responsive design untuk laporan UAS BAB IV.
