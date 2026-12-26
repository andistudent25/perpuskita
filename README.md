# PerpusKita 📚

Aplikasi perpustakaan kampus berbasis web. Pengunjung dapat melihat katalog,
membaca buku gratis, dan menjelajahi Perpustakaan 3D; pengguna yang sudah
masuk dapat meminjam, membeli e-book, mengusulkan dan mengunggah buku,
memberi ulasan, serta mengelola aktivitasnya lewat dashboard. Admin
mengelola buku, pengguna, peminjaman, pesanan, dan moderasi unggahan lewat
dashboard tersendiri.

Proyek kelompok mata kuliah Pemrograman Frontend di Institut Teknologi
Tangerang Selatan (Tugas 3 + UAS).

## Fitur

### Halaman publik

- **Beranda** satu layar dengan hero perpustakaan dan pintasan ke fitur utama.
- **Produk**: katalog buku dari Open Library API plus buku unggahan yang
  sudah terposting, dikelompokkan per kategori (Pemrograman, Sains, Sejarah,
  Fiksi, Bisnis, Seni), dengan pencarian judul/penulis. Buku ditandai
  **gratis dibaca** atau **e-book berbayar** beserta harganya.
- **Detail buku**: sampul besar, penulis, tahun terbit, deskripsi, subjek,
  alamat rak, rating, dan ulasan pembaca.
- **Buku 3D yang bisa dibuka** di halaman detail: sampul berputar seperti
  buku nyata (CSS 3D Transform), halaman isi bisa dibalik satu-satu.
- **Statistik** koleksi (kategori, dekade, penulis terbanyak) dari data API.
- **Tentang**: profil perpustakaan, tim pengembang, dan QR demo.
- **Gerbang publik**: tanpa masuk, pengunjung hanya dapat **Baca** dan
  melihat tombol **Beli**; membeli, meminjam, checkout, Meja Admin, dan
  panel baca Perpustakaan 3D mengarahkan ke halaman Masuk. Tidak ada
  keranjang publik: tidak ada menu Keranjang publik; Beli langsung ke Pesanan Saya.
  Bacaan pengunjung dibatasi **5 halaman** di Produk
  maupun Perpustakaan 3D; halaman berikutnya mengarahkan ke Masuk/Daftar,
  sedangkan pengguna yang sudah masuk membaca tanpa batas.

### Masuk, daftar, dan dashboard pengguna

- **Masuk/Daftar** kartu ringkas di tengah layar dengan logo PerpusKita,
  ikon mata lihat/sembunyi kata sandi, meter kekuatan kata sandi,
  peringatan Caps Lock, Ingat saya, dan kunci anti brute-force
  (5 kali gagal = terkunci 60 detik). Akun kini dikelola **Supabase
  Auth** di server; pendaftar baru selalu berperan sebagai pengguna,
  peran admin ditentukan profil di database, bukan pilihan pendaftar.
- **Verifikasi email OTP 8 digit**: sesudah daftar, pengguna langsung
  diarahkan ke halaman Verifikasi Email untuk memasukkan kode dari
  email (dengan kirim ulang berkala 60 detik), lalu **Verifikasi &
  Masuk**. Kode tidak pernah ditampilkan di layar.
- **Lupa kata sandi halaman tersendiri dengan OTP 8 digit**; kode tidak
  ditampilkan di layar.
- **Dashboard pengguna**: peminjaman dan tenggatnya, usulan buku beserta
  status persetujuan, Buku Saya, pesanan saya, unggah buku, favorit
  bergambar sampul, notifikasi, profil dan kartu anggota digital 3D + QR,
  serta pengaturan.
- **Unggah buku oleh pengguna** (sampul + file e-book PDF) dengan pilihan
  gratis/berbayar dan ajukan harga; unggahan masuk antrean moderasi admin
  sebelum tampil ke publik. Tampilan di website adalah animasi buku 3D
  sebagai pratinjau; pembeli mendapat tombol **PDF Asli** di Buku Saya.
- **Pesanan Saya** di dashboard pengguna: daftar belanja,
  kupon promo, total, dan pembayaran. Klik **Bayar Sekarang** membuka
  pop-up QRIS PerpusKita tepat di tengah layar; tombol **Sudah Scan —
  Tunggu Persetujuan Admin** menutup pop-up dan pesanan masuk ke admin
  untuk diverifikasi manual (QRIS statis, tanpa payment gateway).
- Fitur tambahan: antre buku, pengingat jatuh tempo + perpanjang,
  rekomendasi personal, ukuran huruf pembaca, ulasan terverifikasi,
  diskusi per buku, target baca, lencana pencapaian, acara perpustakaan,
  booking meja belajar, donasi buku, premium, dan laporan penulis.
  Kartu anggota + kode QR ter-generate otomatis saat pengguna mendaftar.
- **Rating dan ulasan** buku oleh pengguna yang sudah masuk.
- **Rekomendasi** "Karena kamu meminjam…" berdasarkan riwayat peminjaman.
- **Denah perpustakaan interaktif**: setiap buku punya alamat rak
  (mis. Rak B3 Tingkat 2) dengan jalur animasi dari pintu ke rak tujuan.

### Dashboard admin

- Ringkasan dan statistik, pengelolaan peminjaman, buku, kategori, dan
  pengguna, pesanan dan pendapatan, persetujuan usulan buku, pengaturan,
  catatan aktivitas, profil, notifikasi, tema, kunci sesi, ekspor/cetak,
  dan backup data lokal.
- **Kelola Buku** dengan **Simpan Draft** dan **Posting ke Publik**
  (status DRAFT/TERPOSTING) serta unggah sampul; buku terposting tampil di
  Produk, pencarian, kategori, dan Buku Saya, dan tombol Baca membuka
  animasi buku 3D yang halamannya bisa dibalik.
- **Moderasi unggahan pengguna**: admin memproses antrean, mengatur harga,
  memilih rak tujuan, lalu **Setuju & Posting** atau **Tolak**; pengguna
  menerima notifikasi hasilnya.

### Perpustakaan 3D

- **Ruangan perpustakaan yang bisa dijelajahi** (Three.js/WebGL, dimuat
  lazy): jalan orang-pertama dengan WASD/tombol panah, seret mouse untuk
  menoleh, Shift untuk berlari, E/Enter/klik untuk berinteraksi, tombol
  sentuh di HP, dan layar penuh yang kokoh dengan mode cadangan.
- Lorong Pemrograman, Sains, Sejarah, dan Fiksi, ditambah rak Koleksi Umum,
  Sastra, dan Koleksi Baru. Rak 4 tingkat sepanjang 19 m dengan buku rapat
  dan kamera bersudut pandang lebar 80° supaya layar penuh terasa luas.
- Buku yang dipilih langsung terbuka dan halamannya bisa dibalik; buku
  dapat ditutup lalu dibawa ke Meja Admin. Buku berbayar hanya dibaca di
  tempat dan dibeli lewat Meja Admin.
- Di dinding masuk ada Garuda Pancasila paling atas, foto Presiden dan
  Wakil Presiden, serta papan nama **PerpusKita**.
  Tembok kanan menjadi galeri 4 lukisan berbingkai emas (Mr. Robot,
  Ir. Soekarno, Mona Lisa, Napoleon); tembok kiri dibiarkan kosong untuk
  pengembangan berikutnya.
- Petugas perpustakaan (NPC) di Meja Admin, pengunjung lain yang berjalan
  di lorong, dan pembaca yang duduk membaca; **mode siang/malam** satu
  klik, HUD satu baris di dalam ruangan, **mading pengumuman + peta
  perpustakaan**, **penunjuk lokasi buku** (garis cahaya di lantai menuntun
  ke raknya), serta **jam dinding waktu nyata**.
- **Meja Admin & Sirkulasi** di dalam ruangan: unggah buku dan pilih rak
  tujuannya, pinjam buku, kembalikan buku, bayar denda keterlambatan
  (Rp1.000/hari), dan beli buku. Pembayaran denda memakai pop-up QRIS
  yang sama di tengah layar seperti checkout Keranjang.
- Kualitas render menyesuaikan FPS perangkat secara otomatis (resolusi
  adaptif, bayangan mati bila FPS rendah) supaya tetap mulus di laptop
  kelas menengah.

### Umum

- **State data lengkap**: loading (skeleton shimmer), error (dengan tombol
  retry), dan empty state di halaman yang mengambil data.
- **Responsive design** mobile-first dan rapi di PC, laptop, dan HP;
  navigasi hamburger di layar kecil.
- **Animasi antarmuka** murni CSS yang menghormati
  `prefers-reduced-motion`, toast notifikasi, dan transisi halaman.
- **Mode gelap** dengan transisi warna halus, tersimpan di localStorage,
  awalnya mengikuti `prefers-color-scheme` sistem operasi.
- **PWA** (manifest + service worker + ikon) dan siap deploy Vercel
  (`vercel.json`).

## Teknologi

- React 18 + Vite 6
- CSS biasa (custom properties, Flexbox, Grid, media query, keyframes)
- Three.js (Perpustakaan 3D WebGL, chunk terpisah/lazy)
- Open Library API (data buku) + JSONPlaceholder (simulasi POST)
- **Supabase** (Postgres + Auth) sebagai database: tabel `profiles`,
  `books`, `orders`, `proposals`, `reviews`, dan `loans`, semuanya
  dengan **Row Level Security aktif** — pengunjung anonim hanya dapat
  membaca buku terposting dan ulasan publik, pengguna hanya mengakses
  datanya sendiri, dan admin mendapat akses moderasi lewat kebijakan
  khusus. Skema ada di `supabase/schema.sql`.
- localStorage masih dipakai masa peralihan untuk sebagian data
  transaksi (peminjaman, favorit, unggahan, pesanan) sebelum semuanya
  dipindahkan ke database.

## Cara Menjalankan

Prasyarat: Node.js 18+ dan npm.

Buat file `.env` dari `.env.example`, lalu isi alamat dan kunci publik
Supabase project kamu (jangan pernah menaruh kunci `service_role` di
frontend):

```bash
VITE_SUPABASE_URL=https://<ref-project>.supabase.co
VITE_SUPABASE_ANON_KEY=<kunci publik/anon project>
```

Tanpa kedua variabel itu aplikasi tetap jalan, tetapi koneksi database
nonaktif. Skema database dibuat dengan menjalankan `supabase/schema.sql`
di SQL Editor dashboard Supabase.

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
├── vercel.json                 # konfigurasi deploy Vercel
├── .env.example                # contoh variabel lingkungan (Supabase)
├── supabase/
│   └── schema.sql              # skema tabel + Row Level Security
├── public/                     # manifest.webmanifest, sw.js, icon.svg,
│                               # hero-perpustakaan.jpg, garuda.jpg,
│                               # presiden.jpg, wakil-presiden.jpg,
│                               # lukisan-mr-robot.jpg, lukisan-soekarno.jpg,
│                               # lukisan-mona-lisa.jpg, lukisan-napoleon.jpg
└── src/
    ├── main.jsx                # titik masuk aplikasi (+ registrasi SW)
    ├── App.jsx                 # komponen akar + navigasi halaman
    ├── index.css               # seluruh gaya + animasi (mobile-first)
    ├── services/
    │   ├── api.js              # semua panggilan API (GET & POST)
    │   ├── location.js         # alamat rak deterministik per buku
    │   ├── reviews.js          # rating & ulasan buku
    │   ├── sounds.js           # bunyi buku/halaman (WebAudio)
    │   ├── supabase.js         # koneksi database Supabase
    │   └── store.js            # penyimpanan data lokal (localStorage)
    ├── context/
    │   ├── AuthContext.jsx     # akun, peran, sesi masuk
    │   └── BorrowContext.jsx   # daftar pinjam, pinjaman, denda, pesanan
    ├── components/
    │   ├── Header.jsx          # navigasi publik + hamburger + badge
    │   ├── BookCard.jsx        # kartu buku
    │   ├── Book3D.jsx          # buku 3D bisa dibuka & dibalik halamannya
    │   ├── Bookshelf.jsx       # lemari rak kayu katalog
    │   ├── LibraryRoom.jsx     # ruangan CSS 3D parallax
    │   ├── LibraryMap.jsx      # denah + jalur ke rak tujuan
    │   ├── MemberCard.jsx      # kartu anggota digital + QR
    │   ├── Recommendations.jsx # rekomendasi dari buku yang dipinjam
    │   ├── SearchBar.jsx       # kolom pencarian
    │   ├── CategoryFilter.jsx  # chip filter kategori
    │   ├── Stars.jsx           # bintang rating
    │   ├── StatusViews.jsx     # loading skeleton / error / empty
    │   └── Toast.jsx           # notifikasi kecil
│                               # (+ logo-perpuskita.svg dan
│                               #  qris-perpuskita.png di public/)
    └── pages/
        ├── HomePage.jsx        # beranda hero satu layar
        ├── ProductsPage.jsx    # katalog Produk gratis/berbayar
        ├── BookDetailPage.jsx  # detail buku + buku 3D + ulasan
        ├── AuthPage.jsx        # masuk/daftar satu halaman + OTP
        ├── DashboardPage.jsx   # pengarah dashboard sesuai peran akun
        ├── AdminDashboard.jsx  # dashboard admin + moderasi unggahan
        ├── UserDashboard.jsx   # dashboard pengguna
        ├── BorrowPage.jsx      # daftar pinjam + Pinjaman Saya
        ├── ProposalPage.jsx    # form usulan buku
        ├── CartPage.jsx        # keranjang + pop-up QRIS pembayaran
        ├── Room3DPage.jsx      # Perpustakaan 3D + Meja Admin (lazy)
        ├── StatsPage.jsx       # statistik koleksi dari API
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

Catatan: Open Library hanya menyediakan GET (read-only), jadi pengiriman
form POST disimulasikan ke JSONPlaceholder. Akun dan profil sudah
dikelola Supabase Auth + Postgres dengan Row Level Security aktif di
semua tabel; sebagian data transaksi masih disimpan di localStorage
masa peralihan sebelum dipindahkan seluruhnya ke database.

## Keputusan Desain

- **Navigasi dengan state**, bukan library routing: cukup untuk
  halaman-halaman aplikasi ini dan menunjukkan penguasaan `useState` +
  conditional rendering.
- **Semua fetch di `services/api.js`**: komponen tidak tahu alamat API,
  perubahan endpoint cukup di satu file.
- **Context API untuk autentikasi dan sirkulasi**: Header, kartu buku,
  dashboard, dan Perpustakaan 3D membaca state yang sama tanpa oper props
  berantai.
- **Peran dari akun, bukan pilihan pendaftar**: pendaftar baru selalu
  pengguna; dashboard admin hanya terbuka untuk akun berperan admin.
- **Keamanan di server, bukan di tampilan**: Row Level Security di
  Supabase yang menentukan siapa boleh membaca/menulis apa, jadi
  menyembunyikan menu di frontend bukan satu-satunya pengaman. Kunci
  yang dipakai frontend hanya kunci publik (anon); kunci
  `service_role` tidak pernah masuk kode website.
- **Moderasi sebelum publik**: unggahan pengguna tidak langsung tampil;
  admin memeriksa, mengatur harga dan rak, baru mempostingnya.
- **Animasi antarmuka murni CSS**: ringan, dan setiap animasi bisa
  dijelaskan dari `index.css` (keyframes + transition). Three.js hanya
  dipakai untuk Perpustakaan 3D dan dimuat lazy, jadi halaman publik tidak
  ikut menanggung ukuran bundel 3D.
- **Mobile-first**: gaya dasar untuk HP, media query `min-width` menambah
  kolom dan mengubah navigasi; semua halaman rapi di PC, laptop, dan HP.

## Tim Pengembang

| Nama | NIM | Peran |
| --- | --- | --- |
| Andi Taufiq Zuhair Pangeran | 1003250072 | Frontend — halaman katalog & pencarian |
| Agung Bagaskara | 1002250058 | Frontend — detail buku & daftar pinjam |
| Yusuf Maulana | 1003250028 | Integrasi API & dokumentasi |

## Tangkapan Layar

Tambahkan screenshot tampilan mobile dan desktop di sini sebagai bukti
responsive design untuk laporan UAS BAB IV.


## Pembaruan 25 Desember 2026

- Tema gelap permanen.
- Notifikasi admin dan pengguna berupa tabel halaman khusus dengan kolom Pesan, Tanggal, Status, Timer, serta tombol Hapus Semua Pesan.
- Tabel Supabase `notifications` dengan Row Level Security.
- Akun demo dihapus dari kode produksi.


## Catatan remediasi keamanan (wajib dibaca)

Source ini menggunakan Supabase Auth sebagai satu-satunya mekanisme autentikasi. Akun/password fallback browser telah dihapus. Setelah memperbarui source, jalankan `supabase/SECURITY_HARDENING.sql` di Supabase SQL Editor setelah melakukan backup dan meninjau policy yang sudah ada. Lalu jalankan query verifikasi dalam `supabase/SECURITY_VERIFICATION.sql`.

Jangan pernah menaruh `service_role` key di variabel `VITE_*` atau kode frontend. Variabel `VITE_SUPABASE_ANON_KEY` memang tersedia di browser; keamanan data wajib berasal dari RLS dan validasi database.

Pengajuan usulan dan pinjaman memakai Supabase. Checkout pembelian sengaja dinonaktifkan sampai katalog harga tepercaya dan perhitungan total sisi server tersedia. Jangan mengaktifkan pembayaran berdasarkan total yang dikirim browser.

Laporan batasan dan bukti build tersedia di `REMEDIATION_STATUS.md`. Migrasi SQL belum dijalankan pada project Supabase pengguna dan belum dianggap terverifikasi sampai query pengujian dijalankan.
