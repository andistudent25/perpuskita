# LAPORAN AUDIT SOURCE CODE — PERPUSKITA

**Tanggal pemeriksaan:** 26 Desember 2026  
**Stack:** React 18, Vite 6, Supabase JS, PostgreSQL/Supabase RLS, Three.js  
**Jenis audit:** static code review, review konfigurasi, pemeriksaan duplikasi, dan build verification  
**Status:** audit source selesai; pengujian langsung ke project Supabase/production belum dilakukan.

---

## 1. Ringkasan eksekutif

Source ZIP berhasil dibaca. Paket berisi 4.993 entri (termasuk `node_modules`, `.git`, dan hasil build `dist`). Folder `src` memiliki 43 entri di ZIP (termasuk direktori); setelah ekstraksi terdapat 38 file source. `src/index.css` berukuran sekitar 103 KB dan sekitar 2.187 baris dengan banyak aturan media query dan override selector.

**Kesimpulan:** proyek memiliki fondasi React/Vite yang dapat dibangun, tetapi belum aman untuk dianggap siap produksi. Risiko terbesar ada pada desain autentikasi fallback dan kebijakan Row Level Security (RLS), bukan pada React/Vite. Ditemukan pula operasi sinkronisasi yang berpotensi membuat data ganda dan ketidakkonsistenan data antara localStorage dengan Supabase.

### Temuan dengan prioritas tertinggi

1. **Kritis — profil sendiri dapat mengubah kolom `role` melalui policy RLS yang terlalu luas.** Jika hak `UPDATE` tabel tersedia bagi role `authenticated`, pengguna dapat mencoba mengubah role miliknya sendiri menjadi `admin`. Fungsi `is_admin()` kemudian mempercayai kolom tersebut. Ini dapat membuka akses admin jika database menggunakan pola ini tanpa pembatasan tambahan.
2. **Tinggi — mode autentikasi fallback menyimpan password plaintext di `localStorage` dan mempercayai role dari data browser.** Isi `localStorage` dapat diubah oleh pemilik browser; itu bukan sumber otorisasi.
3. **Tinggi — pemilik buku dapat mengubah seluruh kolom buku, termasuk status moderasi, melalui policy `books owner all`.** Pemilik berpotensi melewati alur moderasi dengan mengubah status sendiri menjadi `posted`.
4. **Tinggi — pemilik pesanan dan pinjaman diberi policy `FOR ALL`.** Field sensitif seperti `total`, `status`, `returned`, `fine_paid`, dan `due_at` tidak dibatasi sebagai data yang hanya boleh diubah server/admin.
5. **Tinggi — formulir peminjaman/usulan menggunakan JSONPlaceholder sebagai backend simulasi.** Pengiriman bukan penyimpanan transaksi PerpusKita yang nyata; data nama dan daftar buku dikirim ke layanan pihak ketiga.
6. **Tinggi — sync lokal ke Supabase tidak idempoten.** Pesanan, usulan, dan ulasan dapat tersisip ulang ketika `writeJson()` dipanggil berulang. Blok sync pinjaman duplikat telah dihapus dari salinan bersih.
7. **Sedang — banyak state di `localStorage` memakai key global lintas akun.** Pengguna berbeda pada browser/perangkat yang sama dapat melihat atau mengubah data favorit, keranjang, pinjaman, dan data lokal lain yang tidak dipisahkan berdasarkan ID pengguna.
8. **Sedang — ekspor CSV belum menetralkan formula spreadsheet.** Nilai yang diawali `=`, `+`, `-`, atau `@` dapat ditafsirkan sebagai formula ketika CSV dibuka di aplikasi spreadsheet.
9. **Sedang — aturan CSS responsif admin/tabel saling menimpa dan belum memiliki drawer sidebar mobile yang sesungguhnya.** Ini sesuai dengan sebagian masalah tampilan yang terlihat di screenshot.

**Jangan deploy ke publik sebagai aplikasi transaksi/admin sebelum temuan Critical dan High ditangani serta diuji pada project Supabase yang sebenarnya.**

---

## 2. Cakupan dan batas audit

### Yang diperiksa

- Struktur proyek, `package.json`, `package-lock.json`, konfigurasi Vite, `index.html`, dan `vercel.json`.
- Komponen React pada `src/`, termasuk autentikasi, dashboard, admin, pengguna, katalog, peminjaman, reader, dan halaman 3D.
- CSS utama dan breakpoint responsive.
- `supabase/schema.sql`, policy RLS, serta fungsi database.
- Service layer dan sinkronisasi localStorage ke Supabase.
- File service worker publik.
- Duplikasi byte-identik, blok kode redundan, JSX tidak terjangkau, dan warning build.
- Pemindaian pola umum untuk secret/token pada berkas dan riwayat Git yang tersedia.

### Yang tidak dapat dibuktikan dari ZIP

- Keadaan aktual project Supabase, grant database, policy tambahan yang dibuat di dashboard, trigger, Edge Functions, bucket, dan isi data produksi.
- Apakah situs produksi benar-benar dapat dieksploitasi dari internet.
- Validitas konfigurasi environment yang digunakan saat deployment.
- Hasil `npm audit` dari registry. Percobaan audit dependency tidak dapat tersambung ke `registry.npmjs.org` pada lingkungan pemeriksaan (`EAI_AGAIN`), sehingga status seluruh dependency **belum terverifikasi**.
- Pengujian browser interaktif pada seluruh ukuran HP/tablet/laptop tidak dilakukan sebagai bagian dari audit ZIP ini.

Audit ini merupakan pemeriksaan defensif terhadap source code yang diberikan, bukan penetration test terhadap sistem live. Tidak ada klaim bahwa seluruh kerentanan telah dieksploitasi atau bahwa aplikasi sudah aman.

---

## 3. Detail temuan keamanan

### SEC-01 — Perubahan role profil sendiri

**Severity: CRITICAL**  
**File:** `supabase/schema.sql`  
**Policy:** `profiles own`

```sql
create policy "profiles own"
on public.profiles
for all
using (auth.uid() = id);
```

Policy ini mengatur seluruh operasi pada baris profil milik pengguna. Policy tidak memisahkan `SELECT`, `INSERT`, `UPDATE`, dan `DELETE`, serta tidak membatasi perubahan kolom `role`. Untuk operasi `UPDATE`, kondisi `USING` juga menjadi pemeriksaan baris hasil ketika `WITH CHECK` tidak didefinisikan. Karena `id` tetap milik pengguna, policy tidak mencegah perubahan `role`.

Fungsi `public.is_admin()` menganggap `profiles.role = 'admin'` sebagai bukti status admin. Akibatnya, bila role `authenticated` memiliki hak UPDATE yang sesuai, model otorisasi ini berpotensi membiarkan pengguna menaikkan haknya sendiri.

**Remediasi wajib:**
- Hapus policy `FOR ALL` tersebut dan pecah menjadi policy per operasi.
- Izinkan user biasa membaca profil sendiri dan mengubah hanya kolom profil yang aman, misalnya `name`, `email`, dan `photo_url`.
- Cabut hak UPDATE terhadap kolom `role` dari `authenticated`.
- Penetapan/perubahan role admin hanya boleh melalui alur administratif tepercaya, bukan browser user.
- Audit semua policy yang bergantung pada `public.is_admin()` setelah role diperbaiki.
- Tambahkan pengujian RLS untuk user biasa, admin, dan anon.

### SEC-02 — Fallback autentikasi tidak aman

**Severity: HIGH**  
**File:** `src/context/AuthContext.jsx`

Temuan:
- Daftar user dan sesi dibaca dari `localStorage`.
- Fallback register menaruh properti `password` ke objek user yang kemudian disimpan ke `localStorage`.
- Fallback login membandingkan password dari data browser.
- Role user/admin yang dipakai untuk tampilan berasal dari objek client.
- Ketika `supabase.auth.getSession()` tidak menemukan sesi, kode tidak membersihkan sesi lokal lama.
- `logout()` hanya mengatur state lokal ke `null`, tidak memanggil `supabase.auth.signOut()`.

**Dampak:** data browser dapat diedit; password yang disimpan bisa dibaca oleh script yang berjalan pada origin yang sama; logout UI tidak selalu berarti sesi Supabase telah dicabut. Ini tidak boleh menjadi mekanisme autentikasi untuk produksi.

**Remediasi wajib:**
- Nonaktifkan fallback password lokal pada production build. Jika Supabase tidak dikonfigurasi, tampilkan error konfigurasi dan jangan memberi login admin/user palsu.
- Hapus penyimpanan password lokal; gunakan Supabase Auth.
- Panggil `supabase.auth.signOut()` saat logout dan tangani errornya.
- Gunakan event `onAuthStateChange` dan sinkronkan sesi dari Supabase, bukan dari objek `localStorage` buatan sendiri.
- Setiap operasi admin harus diverifikasi oleh RLS/backend. Sembunyikan menu admin hanya untuk UX, bukan sebagai kontrol keamanan.
- Periksa semua akun demo atau password yang pernah tersimpan di browser dan minta reset bila pernah digunakan sungguhan.

### SEC-03 — Pemilik buku dapat mengubah status moderasi

**Severity: HIGH**  
**File:** `supabase/schema.sql`  
**Policy:** `books owner all`

```sql
create policy "books owner all"
on public.books
for all
using (auth.uid() = owner);
```

Policy memberi pemilik cakupan seluruh operasi pada baris buku miliknya. Tidak ada pemisahan kolom yang melarang pemilik mengubah `status` dari status menunggu menjadi `posted`. Ini berisiko melewati moderasi jika frontend/admin mengandalkan status `menunggu`.

**Remediasi:** pisahkan operasi INSERT/SELECT/UPDATE/DELETE; pastikan insert pemilik selalu menghasilkan status awal yang ditentukan server; perubahan status moderasi hanya melalui admin/backend tepercaya. Jangan mengandalkan nilai `status` dari payload browser.

### SEC-04 — Pesanan dan pinjaman dapat mengubah field yang seharusnya otoritatif

**Severity: HIGH**  
**File:** `supabase/schema.sql`  
**Policy:** `orders own`, `loans own`

Policy `FOR ALL` pada `orders` dan `loans` mengizinkan pengguna mengelola baris miliknya tanpa pemisahan field sensitif. Untuk pesanan, `total` dan `status` harus berasal dari kalkulasi serta proses server. Untuk pinjaman, `returned`, `fine_paid`, tanggal jatuh tempo, dan keputusan persetujuan tidak boleh ditentukan sepihak dari klien.

**Remediasi:** user hanya boleh membuat permintaan transaksi dan membaca data miliknya; state pembayaran, status pesanan, status pengembalian, denda, serta persetujuan harus dikelola backend/Admin. Terapkan policy yang spesifik dan uji dengan beberapa akun.

### SEC-05 — Policy proposal terlalu terbuka dan tidak ada alur admin lengkap

**Severity: HIGH/MEDIUM (tergantung grant tabel)**  
**File:** `supabase/schema.sql`

```sql
create policy "proposals insert"
on public.proposals
for insert
with check (true);
```

Policy tanpa `TO` berlaku untuk role `public`; operasi tetap memerlukan grant SQL yang sesuai. Dengan grant INSERT bagi `anon`/`authenticated`, siapa pun yang memiliki akses tersebut dapat mengirim data proposal tanpa pembatasan kepemilikan/validasi. Skema yang dikirim juga tidak memperlihatkan policy admin lengkap untuk membaca dan memproses proposal, pesanan, pinjaman, dan seluruh buku non-posted.

**Remediasi:** tentukan apakah proposal memang boleh dikirim tanpa login. Batasi panjang dan bentuk input, lakukan rate limiting pada backend, pisahkan data pengusul dari field yang bisa dipalsukan, serta buat policy admin eksplisit untuk SELECT/UPDATE. Verifikasi grant aktual di Supabase.

### SEC-06 — Operasi sync menghasilkan baris duplikat

**Severity: HIGH untuk integritas data**  
**File:** `src/services/store.js`

`writeJson()` menyimpan data ke localStorage lalu memanggil `syncToSupabase()` tanpa menunggu hasilnya. Untuk key proposal dan order, kode mengambil entri teratas lalu melakukan INSERT setiap kali key ditulis ulang. Tidak ada idempotency key atau ID transaksi lokal yang unik untuk mencegah pengiriman ulang. Reviews juga di-INSERT berulang saat daftar lokal disinkronkan.

Pada versi awal yang diterima, terdapat dua blok sinkronisasi `perpuskita-loans` yang mengirim pinjaman serupa. **Satu blok duplikat telah dihapus pada salinan bersih.**

**Remediasi lanjutan:** gunakan ID unik per transaksi lokal dan kolom unique di database; lakukan UPSERT berdasarkan ID stabil; catat status sync; jangan menelan error tanpa logging yang aman; jangan mengulang INSERT hanya karena `writeJson()` dipanggil.

### SEC-07 — Data formulir dikirim ke backend simulasi

**Severity: HIGH untuk privasi/keutuhan transaksi**  
**File:** `src/services/api.js`

`POST_URL` default ke `https://jsonplaceholder.typicode.com/posts`. Komentar source menyebut endpoint ini sebagai simulasi. Dengan demikian, peminjaman/usulan yang dikirim lewat fungsi `postForm()` bukan transaksi yang tersimpan di backend PerpusKita. Payload yang mengandung nama dan daftar buku dikirim ke layanan pihak ketiga.

**Remediasi:** sebelum produksi, ganti dengan backend milik proyek atau Supabase Edge Function yang tervalidasi. Kirim hanya data yang diperlukan, tampilkan status simulasi secara jujur selama backend nyata belum tersedia, dan jangan mengirim data pribadi ke endpoint demo.

### SEC-08 — Data localStorage tidak dipisahkan per akun

**Severity: MEDIUM**  
**File terkait:** `src/context/BorrowContext.jsx`, `src/pages/UserDashboard.jsx`, `src/services/store.js`, `src/services/reviews.js`

Key seperti favorites, cart, loans, orders, proposals, dan custom books bersifat global pada origin browser, bukan namespace per user. Ketika beberapa akun memakai browser/perangkat yang sama, data lokal bisa bercampur atau terlihat lintas akun.

**Remediasi:** pindahkan data akun ke database dengan `user_id` dan RLS. Bila tetap memakai cache lokal, namespace menggunakan ID user Supabase dan bersihkan cache akun saat logout/account switch. Jangan simpan secret/password di localStorage.

### SEC-09 — Import backup dapat menimpa state aplikasi

**Severity: MEDIUM**  
**File:** `src/pages/AdminDashboard.jsx`

Backup export mengambil key yang berawalan `perpuskita-`, yang dapat mencakup sesi, daftar pengguna, atau state autentikasi lokal. Import menerima key dengan prefix yang sama dan menulisnya ke localStorage tanpa allowlist dan validasi skema.

**Remediasi:** whitelist hanya key data yang memang boleh dibackup; tolak `users`, `session`, auth, token, dan key internal; validasi struktur/ukuran setiap objek sebelum impor; lakukan preview dan konfirmasi; jangan pernah mengimpor role atau sesi autentikasi.

### SEC-10 — CSV formula injection

**Severity: MEDIUM**  
**File:** `src/pages/AdminDashboard.jsx`

Ekspor CSV mengutip dan meng-escape tanda kutip, tetapi belum menetralkan nilai yang diawali karakter formula spreadsheet seperti `=`, `+`, `-`, `@` atau karakter kontrol tertentu. Jika data berasal dari pengguna lalu diekspor dan dibuka di spreadsheet, nilainya dapat diperlakukan sebagai formula.

**Remediasi:** netralkan prefix formula pada semua cell yang diekspor (misalnya awali apostrof sesuai kebijakan aplikasi), tetap lakukan quoting CSV, dan uji dengan data yang sengaja mengandung prefix tersebut.

### SEC-11 — Upload file belum memiliki validasi server-side yang cukup

**Severity: MEDIUM**  
**File terkait:** `src/pages/AdminDashboard.jsx`, `src/pages/UserDashboard.jsx`

Beberapa validasi ukuran/tipe dilakukan di browser. File PDF pengguna disimpan sebagai base64 di localStorage. File 10 MB dapat membesar sekitar sepertiga saat menjadi base64 dan menghabiskan kuota browser; client-side checks juga dapat dilewati. Validasi MIME dari nama/ekstensi tidak cukup untuk memvalidasi konten.

**Remediasi:** upload melalui Storage/backend dengan validasi ukuran, MIME dan magic bytes di server; gunakan bucket/private access sesuai kebutuhan; jangan simpan PDF besar sebagai base64 di localStorage; terapkan batas ukuran dan kebijakan akses.

### SEC-12 — Service worker berpotensi cache semua GET

**Severity: MEDIUM bersyarat**  
**File:** `public/sw.js`, `src/main.jsx`

Service worker lama melakukan cache untuk setiap request GET, bukan hanya aset publik. Pola ini dapat menyimpan response API atau data terautentikasi ke Cache Storage bila worker tersebut aktif. `main.jsx` saat ini mencoba unregister service worker pada startup, tetapi worker lama dapat tetap mengontrol halaman sampai siklus navigasi/update selesai.

**Remediasi:** bila PWA offline tidak diperlukan, hapus worker lama dan bersihkan cache lama; bila diperlukan, whitelist aset statis same-origin saja, jangan cache endpoint Auth/REST/private storage, gunakan strategi yang sadar autentikasi, dan bersihkan cache saat logout.

### SEC-13 — Security headers belum lengkap

**Severity: LOW/MEDIUM**  
**File:** `vercel.json`

Header yang sudah ada: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, dan `Permissions-Policy`. Belum ada Content-Security-Policy dan Strict-Transport-Security.

**Remediasi:** rancang CSP dalam mode Report-Only terlebih dahulu dan sesuaikan host eksternal yang benar-benar dipakai (Supabase, Open Library, Turnstile, dan aset lainnya). Aktifkan HSTS hanya setelah domain produksi selalu HTTPS dan konfigurasi subdomain dipastikan.

---

## 4. Audit responsive UI/UX dari source

### Temuan

- `index.html` sudah memiliki meta viewport yang benar (`width=device-width, initial-scale=1.0`). Jadi meta viewport bukan penyebab utama yang teridentifikasi.
- `src/index.css` sangat besar dan berisi 39 blok media query, dengan selector penting yang didefinisikan berulang. Banyak override dapat membuat hasil akhir sulit diprediksi.
- `.admin-sidebar` ditemukan pada banyak blok CSS. Pada breakpoint mobile, sidebar dibuat statis/menumpuk dan tidak ada mekanisme drawer/hamburger yang jelas pada JSX admin. Ini bukan pola navigasi mobile yang ideal.
- Ada aturan media query pada rentang sampai 900px yang menarget `.admin-layout`/`.user-layout`, sedangkan wrapper utama yang ditemukan memakai `.admin-shell`. Ini membuat sebagian aturan kemungkinan tidak pernah mengenai elemen yang dimaksud.
- `.admin-table` dan selector turunannya memiliki aturan width, `table-layout`, serta `min-width` yang saling menimpa. Pengalaman tabel mobile berisiko menjadi horizontal scroll/clip yang tidak konsisten.
- Aturan `.product-grid` menggunakan `auto-fill` dan minimum lebar kartu; perilaku jumlah kolom berubah mengikuti ruang kontainer. Setiap breakpoint perlu diuji dengan viewport nyata.
- `.book-grid` sudah memiliki breakpoint bertahap, tetapi masih perlu disamakan dengan kartu katalog yang benar-benar dipakai halaman lain.
- Header memiliki aturan navigasi pada beberapa rentang breakpoint yang saling tumpang tindih; perlu dikonsolidasikan setelah UI diuji.
- E-book reader perlu memastikan mode satu halaman pada HP dan mode dua halaman hanya saat viewport cukup lebar.
- Halaman Three.js perlu memastikan ukuran renderer mengikuti ukuran container dan kontrol sentuh tidak menutupi area interaksi.

### Urutan perbaikan yang disarankan

1. Satukan token ukuran, breakpoints, dan container global.
2. Buat satu state navigasi mobile untuk drawer admin; pastikan fokus keyboard, tombol close, overlay, ESC, dan scroll lock.
3. Definisikan perilaku tabel: card layout pada tabel yang cocok atau wrapper `overflow-x:auto` dengan indikator scroll.
4. Konsolidasikan selector `.admin-table`, `.admin-sidebar`, `.admin-shell`, `.product-grid`, `.book-grid`, dan header nav.
5. Uji viewport 320, 360, 375, 390, 414, 430, 768, 820, 900, 1024, 1280, dan 1440 CSS px.
6. Uji portrait/landscape, browser mobile normal, serta browser dengan mode situs desktop secara terpisah.
7. Bandingkan screenshot sebelum/sesudah pada viewport yang sama; jangan menyatakan lulus hanya dari tampilan desktop.

**Catatan Chrome:** opsi “Situs desktop” memaksa browser meminta layout desktop dan mengecilkan halaman agar muat di layar fisik HP. Itu bukan pengganti pengujian responsive mode mobile. Aplikasi sebaiknya tetap memiliki tampilan desktop yang benar, tetapi QA mobile dilakukan dalam mode situs seluler.

---

## 5. Audit duplikasi dan cleanup yang sudah dilakukan pada salinan bersih

Perubahan yang sudah diterapkan pada source bersih:

1. `src/services/store.js`: menghapus blok kedua sinkronisasi `perpuskita-loans` yang duplikat. Satu blok tetap dipertahankan. Risiko duplicate INSERT proposal/order/review masih ada dan belum diubah karena memerlukan desain ID idempotensi/data migration.
2. `src/pages/DashboardPage.jsx`: menghapus JSX lama yang tidak dapat dijalankan karena berada setelah `return` yang sudah mengakhiri fungsi. Jalur login/admin/user yang aktif tetap dipertahankan.
3. `src/pages/AdminDashboard.jsx`: memperbaiki `colgroup` JSX yang sebelumnya memiliki `/> />` dan memunculkan warning parser.
4. `src/index.css`: menghapus satu kemunculan tambahan dari tiga rule yang identik byte-for-byte:
   - `.admin-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.6rem; }`
   - `.auth-card::-webkit-scrollbar{display:none}`
   - `.admin-table .admin-user-actions { flex-wrap: nowrap; }`
5. `src/App.jsx`: menghapus destructuring `isAdmin` yang tidak dipakai pada komponen shell.
6. `src/context/AuthContext.jsx`: menyederhanakan `if (supabase && true)` menjadi `if (supabase)`.

### Duplikasi yang tidak dihapus

Dalam ZIP awal terdapat 17 pasang file identik antara `public/` dan `dist/`. Ini adalah salinan aset publik ke output build Vite, bukan duplikasi source yang perlu dihapus dari `public/`. Arsip source bersih tidak menyertakan `dist/` karena folder tersebut hasil build yang dapat dibuat ulang.

CSS masih memiliki banyak selector berulang yang **tidak identik** dan berfungsi sebagai override. Itu belum dihapus otomatis karena penghapusan massal berisiko mengubah tampilan. Konsolidasi perlu dilakukan per komponen sambil membandingkan screenshot.

---

## 6. Dependency, build, dan konfigurasi deployment

### Versi yang diperiksa

- React: `18.3.1`
- React DOM: `18.3.1`
- Vite dari lockfile/node_modules: `6.4.6`
- `@vitejs/plugin-react` dari package declaration: `^4.3.4`
- Three.js: `0.188.0`
- Supabase JS: `^2.121.0`

### Vite dev server — CVE-2026-140097

GitHub Advisory mengidentifikasi CVE-2026-140097 pada Vite dan menyebut versi patched `6.4.6` untuk jalur Vite 6. Kerentanan relevan bila dev server secara eksplisit diekspos ke network dengan `--host` atau opsi `server.host`. Lockfile proyek menunjukkan Vite `6.4.6`, yaitu versi perbaikan yang tercantum. Tetap jangan membiarkan dev server terbuka ke jaringan yang tidak dipercaya. Saat menguji dari perangkat lain melalui Tailscale, batasi akses ke jaringan tailnet sendiri dan jangan gunakan port forwarding publik. Lihat [GitHub Advisory CVE-2026-140097](https://github.com/advisories/GHSA-p4f5-76q4-ffq7).

### Build verification

Build dijalankan langsung melalui file CLI Vite dan berhasil:

```text
node ./node_modules/vite/bin/vite.js build
✓ 105 modules transformed
✓ built in 3.09s
```

Warning yang masih tersisa:
- `supabase.js` dimuat secara static import dan dynamic import sekaligus; dynamic import tidak dapat membentuk chunk terpisah seperti yang diharapkan.
- Chunk `Room3DPage` sekitar 584.81 kB minified (150.14 kB gzip), di atas batas warning Vite 500 kB. Karena halaman 3D merupakan fitur khusus, pertimbangkan pemisahan chunk Three.js/controls atau optimasi import, tetapi ukur hasilnya sebelum mengubah konfigurasi.

**Catatan lingkungan pengujian:** pemanggilan `npm run build` pada hasil ekstraksi lokal gagal karena shim `node_modules/.bin/vite` di lingkungan ekstraksi tidak menunjuk ke target yang benar. CLI Vite langsung berhasil. Arsip bersih tidak menyertakan `node_modules`; setelah `npm install`/`npm ci` di mesin pengguna, validasi ulang dengan `npm run build`.

### Test, lint, dependency audit

- `package.json` hanya mendefinisikan `build`, `dev`, dan `preview`; belum ada script `test` atau `lint`.
- `npm audit` tidak dapat diselesaikan karena registry tidak dapat dijangkau dari sandbox. Ini bukan bukti bahwa dependency aman atau rentan; status audit dependency masih belum diketahui.
- Menurut dokumentasi npm, `npm audit` memerlukan akses registry untuk mengambil advisori dan membandingkannya dengan dependency tree. Jalankan di terminal yang mempunyai koneksi internet: `npm audit`.

---

## 7. Secret scanning

- Tidak ditemukan file `.env`, `.env.local`, atau private-key file di salinan source yang diperiksa; hanya `.env.example` ditemukan.
- Pemindaian pola umum untuk token JWT Supabase, `sb_secret_`, Stripe live key, AWS access key, GitHub token, dan header private key pada berkas serta riwayat Git yang disertakan tidak menemukan kecocokan.
- Ini bukan jaminan mutlak: format secret lain atau secrets di luar riwayat Git yang disertakan tidak tercakup. Jangan pernah memasukkan `service_role` key atau secret backend ke bundle React/Vite. Variabel `VITE_*` terekspos ke browser.

---

## 8. Rencana remediasi berdasarkan prioritas

### P0 — sebelum aplikasi dipublikasikan

- [ ] Perbaiki policy profil dan lindungi kolom `role` dari user biasa.
- [ ] Audit/fix `is_admin()` dan semua policy admin yang bergantung padanya.
- [ ] Hentikan fallback auth plaintext pada production.
- [ ] Pastikan logout mencabut sesi Supabase.
- [ ] Batasi update buku dan status moderasi.
- [ ] Batasi update total/status pesanan dan state pengembalian/denda pinjaman.
- [ ] Pastikan tidak ada secret/service-role key di client.

### P1 — integritas data dan privasi

- [ ] Ganti JSONPlaceholder dengan backend transaksi yang sebenarnya.
- [ ] Tambahkan ID stabil/idempotency untuk orders, proposals, loans, reviews.
- [ ] Pisahkan localStorage per akun atau pindahkan data akun ke Supabase.
- [ ] Amankan import/export backup.
- [ ] Netralisasi CSV formula injection.
- [ ] Validasi upload pada server dan jangan simpan PDF besar sebagai base64 di localStorage.
- [ ] Persempit cache service worker ke aset publik.

### P2 — kualitas dan maintainability

- [ ] Buat pgTAP/RLS tests untuk tiap tabel.
- [ ] Tambahkan lint, test, dan dependency scanning ke CI.
- [ ] Konsolidasikan CSS override per komponen.
- [ ] Implementasi sidebar admin drawer mobile.
- [ ] Uji tabel, katalog, reader, dan 3D pada berbagai viewport.
- [ ] Optimalkan chunk Three.js dan perbaiki mixed import Supabase.
- [ ] Terapkan CSP Report-Only setelah menginventarisasi host eksternal.

---

## 9. Referensi teknis

- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security): menjelaskan `USING`, `WITH CHECK`, role target, dan security-definer function.
- [GitHub Advisory — CVE-2026-140097 (Vite)](https://github.com/advisories/GHSA-p4f5-76q4-ffq7): affected/patched versions dan syarat eksposur dev server.
- [npm Docs — Auditing package dependencies](https://docs.npmjs.com/auditing-package-dependencies-for-security-vulnerabilities/): cara menjalankan `npm audit` dan cakupan pemeriksaannya.

---

## 10. Kesimpulan akhir

Cleanup duplikasi aman telah diterapkan ke salinan source dan build Vite CLI berhasil. Namun cleanup tersebut **bukan** perbaikan seluruh keamanan aplikasi. Isu autentikasi, otorisasi RLS, transaksi simulasi, integritas sync, dan privasi localStorage masih memerlukan remediasi dan pengujian pada lingkungan Supabase yang sebenarnya.

Gunakan arsip ini sebagai **source yang sudah dibersihkan dari beberapa redundansi terkonfirmasi**, bukan sebagai rilis produksi yang telah lulus security audit. Simpan backup source asli sebelum mengganti workspace.
