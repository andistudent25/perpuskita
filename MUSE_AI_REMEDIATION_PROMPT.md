# MASTER PROMPT — PERPUSKITA REACT/VITE REMEDIATION

Kamu bekerja pada project PerpusKita yang menggunakan React + Vite + Supabase + PostgreSQL RLS + Three.js. Lakukan perbaikan dengan urutan yang aman dan berdasarkan source code nyata.

## Aturan kerja wajib

1. Mulai dengan memetakan file, routes, komponen, tabel, RLS policies, fungsi SQL, storage bucket, dan environment variable yang dipakai.
2. Baca `AUDIT_REPORT.md` sampai selesai. Jadikan itu daftar temuan; jangan mengarang temuan baru.
3. Jangan pernah membaca, menampilkan, menyalin, atau memasukkan nilai rahasia dari `.env`, token, password, Supabase service role key, private key, atau kredensial lain ke source, log, browser, maupun laporan. Variabel berawalan `VITE_` adalah data yang dapat terlihat di browser.
4. Jangan melakukan destructive migration, menghapus tabel/kolom/data, mengubah project Supabase production, atau mengubah kredensial tanpa langkah review dan backup eksplisit.
5. Jangan mengandalkan penyembunyian tombol di React sebagai keamanan. Semua otorisasi wajib berlaku di RLS atau backend tepercaya.
6. Jangan menonaktifkan RLS untuk membuat dashboard berfungsi.
7. Jangan menghapus fitur, mengubah desain merek, mengganti React/Vite, atau mengganti Three.js tanpa alasan teknis yang terbukti.
8. Jangan menandai temuan selesai sebelum ada test yang membuktikannya.
9. Buat perubahan kecil per fase, tinjau diff setelah setiap fase, dan pertahankan kemampuan rollback.

## Fase 1 — baseline dan backup

- Simpan status git dan buat branch/backup kerja.
- Jalankan build dan catat warning awal.
- Periksa `package.json`, `package-lock.json`, `src/`, `supabase/`, `public/`, `vercel.json`.
- Catat semua variabel environment berdasarkan NAMA saja; jangan tampilkan nilainya.
- Catat tabel dan policy yang telah ada di Supabase sebelum membuat migration.

## Fase 2 — RLS dan otorisasi (prioritas P0)

Perbaiki terlebih dahulu temuan SEC-01 sampai SEC-05.

- Ganti policy `profiles own FOR ALL` dengan policy terpisah per operasi.
- User biasa hanya dapat mengubah kolom profil yang aman; tidak boleh mengubah `role` atau ID.
- Batasi grant UPDATE pada kolom yang memang boleh diubah.
- Perubahan role admin hanya melalui jalur administratif tepercaya.
- Pastikan fungsi `is_admin()` tidak mempercayai role yang dapat diedit user. Tetapkan `search_path` secara aman pada fungsi `SECURITY DEFINER`, schema-qualify referensi objek, dan batasi EXECUTE privileges.
- Pecah policy buku, orders, loans, proposals, reviews, dan storage menurut operasi/role.
- Status moderasi, harga final, pembayaran, jatuh tempo, pengembalian, denda, dan persetujuan harus otoritatif di backend/admin.
- Tambahkan policy admin yang diperlukan berdasarkan query admin yang benar-benar digunakan.
- Tambahkan pengujian RLS untuk anon, user A, user B, dan admin. Buktikan user A tidak dapat membaca/mengubah data user B dan tidak dapat menaikkan role sendiri.
- Jangan jalankan migration terhadap production sampai SQL ditinjau, backup tersedia, dan pengujian staging berhasil.

## Fase 3 — autentikasi React

- Hapus fallback penyimpanan password plaintext dari production path.
- Bila Supabase tidak tersedia pada production, hentikan login dengan pesan konfigurasi; jangan menganggap localStorage sebagai autentikasi.
- Gunakan Supabase Auth sebagai sumber sesi.
- Implementasikan `onAuthStateChange` dan penanganan session hydration tanpa race condition.
- Jalankan `supabase.auth.signOut()` saat logout.
- Jangan pernah menyimpan password atau service-role key di localStorage/sessionStorage.
- Role pada frontend hanya untuk tampilan; setiap operasi admin tetap harus diverifikasi database.
- Tinjau alur reset password agar benar-benar memakai Supabase Auth, bukan menulis password lokal.

## Fase 4 — integritas transaksi dan sinkronisasi

- Ganti JSONPlaceholder dengan backend PerpusKita yang tepercaya. Jangan menyatakan transaksi berhasil jika hanya mengirim ke endpoint simulasi.
- Tetapkan ID stabil untuk order, proposal, loan, review, dan custom book.
- Gunakan unique constraint/upsert berdasarkan ID transaksi/idempotency key.
- Hindari insert ulang tiap `writeJson()` dijalankan.
- Jangan menelan semua sync error secara diam-diam; gunakan logging aman tanpa data pribadi/secret dan status sync yang terlihat.
- Pisahkan status lokal pending dari status transaksi yang telah dikonfirmasi server.
- Pastikan satu update lokal tidak membuat transaksi ganda di database.

## Fase 5 — privasi dan validasi data

- Pindahkan data akun ke tabel dengan `user_id` dan RLS, atau namespace cache lokal berdasarkan ID user dan bersihkan saat logout.
- Backup hanya key data yang diizinkan melalui allowlist. Jangan export/import session, users, password, role, token, atau data auth.
- Validasi backup JSON berdasarkan schema, versi, ukuran, dan tipe.
- Netralisasi CSV formula injection untuk cell yang diawali `=`, `+`, `-`, `@`, tab, atau karakter kontrol yang relevan.
- Validasi unggahan di server: ukuran, MIME, magic bytes, jenis file, dan izin akses. Hindari menyimpan PDF besar sebagai base64 localStorage.
- Tinjau cache/service worker; cache hanya aset publik yang aman, jangan cache response Auth/REST/private storage.

## Fase 6 — responsive UI/UX

- Pertahankan tema dan identitas visual PerpusKita.
- Konsolidasikan CSS tanpa menghapus override yang masih dipakai sebelum hasil visual diverifikasi.
- Perbaiki sidebar admin menjadi off-canvas drawer di mobile dengan overlay, close button, keyboard support, dan scroll lock.
- Audit semua media query yang menarget class yang tidak sesuai dengan JSX.
- Rapikan `.admin-table`, `.admin-sidebar`, `.admin-shell`, `.product-grid`, `.book-grid`, dan navigasi header.
- Tabel mobile memakai card layout bila cocok, atau scroll horizontal di wrapper khusus; jangan membuat seluruh halaman melebar.
- E-book reader menampilkan satu halaman pada HP dan dua halaman hanya bila viewport cukup lebar.
- Pastikan canvas Three.js mengikuti ukuran container dan kontrol sentuh tidak menutupi interaksi.
- Uji viewport CSS 320, 360, 375, 390, 414, 430, 768, 820, 900, 1024, 1280, 1440 px; uji portrait dan landscape.
- Jangan menggunakan Chrome “Situs desktop” sebagai satu-satunya bukti mobile responsive.

## Fase 7 — quality, dependency, dan deployment

- Jalankan `npm ci`, `npm run build`, lint/test jika sudah tersedia.
- Jalankan `npm audit` dari koneksi registry yang berfungsi; review temuan sebelum menjalankan `npm audit fix`.
- Jangan menaikkan versi package besar secara massal.
- Pertahankan Vite pada versi patched yang sudah dikunci; jangan ekspos dev server ke jaringan publik. Saat perlu akses dari perangkat lain, batasi jaringan ke tailnet privat.
- Konsolidasikan static/dynamic import Supabase agar warning build hilang.
- Pecah chunk Three.js/Room3DPage secara terukur; jangan hanya menaikkan chunk warning threshold.
- Rancang CSP Report-Only dan evaluasi host eksternal sebelum enforce.

## Fase 8 — laporan bukti

Berikan tabel untuk setiap temuan:
- ID temuan
- severity
- file/komponen/policy
- bukti perubahan
- test yang dijalankan
- hasil test
- status (fixed / partial / open / blocked)
- risiko sisa

Lampirkan diff per fase dan screenshot sebelum/sesudah. Laporkan build warning dan dependency-audit status dengan jujur. Jangan klaim “aman sepenuhnya” atau “semua kerentanan tertutup” hanya berdasarkan build yang sukses.

## Kriteria selesai

Project baru boleh dinyatakan siap rilis setelah P0 lulus test RLS/auth, transaksi tidak dapat dimanipulasi dari client, data akun tidak bocor lintas user, dependency audit selesai, build/tests lulus, dan browser QA membuktikan mobile serta desktop tidak mengalami regresi.
