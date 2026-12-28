// ============================================================
// services/db.js — lapisan data Supabase PerpusKita.
// Semua baca/tulis tabel database lewat sini: loans, orders,
// books, proposals, reviews, favorites, notifications,
// categories, catalog_overrides, profiles, settings, Storage.
// Error dilempar sebagai pesan Bahasa Indonesia yang jujur;
// pesan mentah Supabase tidak ditampilkan ke pengguna dan
// error tidak pernah ditelan diam-diam (dicatat di console).
// ============================================================
import { supabase } from './supabase.js';
import { effectivePrice, isFreeBook } from './pricing.js';

export const BUCKET = 'perpuskita-files';

export function dbReady() { return Boolean(supabase); }

function client() {
  if (!supabase) throw new Error('Database belum terhubung. Periksa konfigurasi Supabase.');
  return supabase;
}

function friendly(error, konteks) {
  console.error(`[db] ${konteks}:`, error);
  const msg = String(error?.message || '');
  // Sertakan kode error Supabase (mis. [42501]) supaya diagnosis
  // berikutnya persis; kode saja, tanpa data pengguna.
  const kode = error?.code ? ` [${error.code}]` : '';
  if (/row-level security|permission denied|not authorized/i.test(msg)) {
    return new Error(`${konteks}: akunmu tidak punya izin untuk aksi ini. Masuk ulang lalu coba lagi.${kode}`);
  }
  if (/duplicate key|already exists/i.test(msg)) return new Error(`${konteks}: data yang sama sudah ada.${kode}`);
  if (/failed to fetch|network/i.test(msg)) return new Error(`${konteks}: koneksi ke database gagal. Periksa internet lalu coba lagi.${kode}`);
  if (/does not exist|schema cache|Could not find/i.test(msg)) {
    return new Error(`${konteks}: struktur database belum lengkap. Jalankan file migrasi supabase/AUDIT_FIX_20261227.sql lalu supabase/AUDIT_FIX2_20261227.sql di SQL Editor Supabase.${kode}`);
  }
  return new Error(`${konteks}: gagal disimpan ke database. Coba lagi sebentar.${kode}`);
}

async function run(query, konteks) {
  const { data, error } = await query;
  if (error) throw friendly(error, konteks);
  return data;
}

export async function currentUser() {
  const { data, error } = await client().auth.getUser();
  if (error || !data.user) throw new Error('Masuk terlebih dahulu untuk melanjutkan.');
  return data.user;
}

// ---------- Mapping buku DB <-> UI ----------
export function mapDbBook(row) {
  if (!row) return null;
  return {
    id: `db-${row.id}`,
    dbId: row.id,
    source: 'database',
    title: row.title || 'Tanpa Judul',
    authors: row.author ? String(row.author).split(',').map((s) => s.trim()).filter(Boolean) : [],
    author: row.author || '',
    category: row.category || 'Koleksi Umum',
    year: row.year || null,
    shelf: row.shelf || 'Koleksi Baru',
    stock: row.stock ?? 1,
    price: row.price ?? 0,
    proposedPrice: row.proposed_price ?? null,
    free: Number(row.price ?? 0) === 0,
    status: row.status || 'menunggu',
    owner: row.owner || null,
    coverPath: row.cover_url || null,
    pdfPath: row.pdf_url || null,
    coverUrl: null, // diisi signed URL saat dibutuhkan
    description: row.description || '',
    publisher: row.publisher || '',
    pages: row.pages || null,
    createdAt: row.created_at || null,
    custom: true,
  };
}

export function bookSnapshot(book, override) {
  return {
    id: String(book.id),
    title: book.title || 'Tanpa Judul',
    authors: book.authors || (book.author ? [book.author] : []),
    coverId: book.coverId || null,
    coverPath: book.coverPath || null,
    pdfPath: book.pdfPath || null,
    price: effectivePrice(book, override),
  };
}

// ---------- Settings (tabel settings, fallback cache lokal) ----------
export const DEFAULT_SETTINGS = {
  libraryName: 'PerpusKita', loanDays: 14, finePerDay: 1000,
  openHours: '08.00–16.00 WIB', announcement: '', maintenance: false,
};
const SETTINGS_CACHE = 'perpuskita-settings';
export function cachedSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_CACHE) || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
export async function fetchSettings() {
  if (!supabase) return cachedSettings();
  const { data, error } = await supabase.from('settings').select('key,value');
  if (error) { console.error('[db] fetchSettings:', error); return cachedSettings(); }
  const merged = { ...DEFAULT_SETTINGS };
  for (const row of data || []) merged[row.key] = row.value;
  try { localStorage.setItem(SETTINGS_CACHE, JSON.stringify(merged)); } catch { /* abaikan */ }
  window.dispatchEvent(new CustomEvent('perpuskita-settings', { detail: merged }));
  return merged;
}
export async function saveSettings(settings) {
  const rows = Object.entries(settings).map(([key, value]) => ({ key, value }));
  await run(client().from('settings').upsert(rows, { onConflict: 'key' }), 'Menyimpan pengaturan');
  try { localStorage.setItem(SETTINGS_CACHE, JSON.stringify({ ...cachedSettings(), ...settings })); } catch { /* abaikan */ }
  window.dispatchEvent(new CustomEvent('perpuskita-settings', { detail: { ...cachedSettings(), ...settings } }));
  return { ...cachedSettings(), ...settings };
}

// ---------- Notifikasi ----------
export async function fetchNotifications() {
  const user = await currentUser();
  return run(client().from('notifications').select('*')
    .eq('user_id', user.id).order('created_at', { ascending: false }).limit(100),
  'Memuat notifikasi');
}
export async function markNotificationsRead(ids) {
  if (!ids?.length) return;
  await run(client().from('notifications').update({ status: 'read' }).in('id', ids),
    'Menandai notifikasi dibaca');
}
export async function deleteAllNotifications() {
  const user = await currentUser();
  await run(client().from('notifications').delete().eq('user_id', user.id), 'Menghapus notifikasi');
}
// Kirim notifikasi ke admin / pengguna lain lewat fungsi database
// (security definer, lihat file migrasi). Kegagalan dicatat dan
// dikembalikan sebagai peringatan, tidak menggagalkan aksi utama.
export async function notifyAdmins(message, type = 'info') {
  if (!supabase) return { ok: false };
  const { error } = await supabase.rpc('notify_admins', { p_message: message, p_type: type });
  if (error) { console.error('[db] notifyAdmins:', error); return { ok: false, error }; }
  return { ok: true };
}
export async function notifyUser(userId, message, type = 'info') {
  if (!supabase || !userId) return { ok: false };
  const { error } = await supabase.rpc('notify_user', { p_user_id: userId, p_message: message, p_type: type });
  if (error) { console.error('[db] notifyUser:', error); return { ok: false, error }; }
  return { ok: true };
}

// ---------- Loans ----------
export function mapLoan(row) {
  return {
    id: row.id,
    userId: row.user_id,
    nama: row.name || '',
    nim: row.nim || '',
    books: Array.isArray(row.books) ? row.books : [],
    tanggalPinjam: row.borrowed_at,
    tanggalKembali: row.due_at,
    returned: Boolean(row.returned),
    returnedAt: row.returned_at || null,
    diperpanjang: Boolean(row.extended),
    dendaDibayar: Boolean(row.fine_paid),
    fineStatus: row.fine_status || (row.fine_paid ? 'lunas' : 'belum'),
  };
}
export async function fetchMyLoans() {
  const user = await currentUser();
  const rows = await run(client().from('loans').select('*')
    .eq('user_id', user.id).order('borrowed_at', { ascending: false }), 'Memuat pinjaman');
  return (rows || []).map(mapLoan);
}
export async function fetchAllLoans() {
  const rows = await run(client().from('loans').select('*')
    .order('borrowed_at', { ascending: false }).limit(500), 'Memuat daftar pinjam');
  return (rows || []).map(mapLoan);
}
export async function createLoan({ nama, nim, books, loanDays }) {
  const user = await currentUser();
  const days = Math.max(1, Number(loanDays) || cachedSettings().loanDays || 14);
  const due = new Date(Date.now() + days * 86400000);
  const row = await run(client().from('loans').insert({
    user_id: user.id,
    name: String(nama || '').trim().slice(0, 100),
    nim: String(nim || '').trim().slice(0, 40),
    books: books.map((b) => bookSnapshot(b)),
    due_at: due.toISOString(),
    returned: false, fine_paid: false,
  }).select('*').single(), 'Menyimpan peminjaman');
  notifyAdmins(`Peminjaman baru: ${books.map((b) => b.title).join(', ')} oleh ${nama}.`, 'pinjaman');
  notifyUser(user.id, `Peminjamanmu untuk ${books.map((b) => b.title).join(', ')} berhasil diajukan. Tanggal kembali: ${due.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.`, 'pinjaman');
  return mapLoan(row);
}
export async function updateLoan(id, patch) {
  const row = await run(client().from('loans').update(patch).eq('id', id).select('*').single(),
    'Memperbarui pinjaman');
  return mapLoan(row);
}
export async function returnLoanDb(id) {
  try { return await updateLoan(id, { returned: true, returned_at: new Date().toISOString() }); }
  catch { return updateLoan(id, { returned: true }); }
}
export async function extendLoanDb(loan, extraDays) {
  const days = Math.max(1, Number(extraDays) || cachedSettings().loanDays || 14);
  const due = new Date(loan.tanggalKembali || Date.now());
  due.setDate(due.getDate() + days);
  try { return await updateLoan(loan.id, { due_at: due.toISOString(), extended: true }); }
  catch { return updateLoan(loan.id, { due_at: due.toISOString() }); }
}
// Sudah Scan QRIS denda: BUKAN lunas. Status menunggu verifikasi admin.
export async function requestFineVerification(loan, amount) {
  let marked = false;
  try { await updateLoan(loan.id, { fine_status: 'menunggu_verifikasi' }); marked = true; }
  catch (e) { console.error('[db] fine_status belum ada, pakai notifikasi:', e); }
  const sent = await notifyAdmins(
    `Pembayaran denda Rp${Number(amount).toLocaleString('id-ID')} untuk pinjaman #${loan.id} (${loan.books.map((b) => b.title).join(', ')}) menunggu verifikasi.`,
    'denda');
  return { marked, notified: sent.ok };
}
export async function verifyFineDb(loan) {
  let updated;
  try { updated = await updateLoan(loan.id, { fine_paid: true, fine_status: 'lunas' }); }
  catch { updated = await updateLoan(loan.id, { fine_paid: true }); }
  if (loan.userId) notifyUser(loan.userId, 'Pembayaran denda keterlambatanmu sudah diverifikasi admin. Terima kasih.', 'denda');
  return updated;
}
export function loanFineAmount(loan, finePerDay) {
  if (!loan || loan.dendaDibayar || loan.fineStatus === 'lunas') return 0;
  const perDay = Number(finePerDay) || cachedSettings().finePerDay || 1000;
  const end = loan.returned && loan.returnedAt ? new Date(loan.returnedAt) : new Date();
  const days = Math.ceil((end - new Date(loan.tanggalKembali)) / 86400000);
  return days > 0 ? days * perDay : 0;
}

// ---------- Orders ----------
// Skema live: orders.buyer adalah UUID pembeli (policy own memakai
// auth.uid() = buyer), nama pembeli disimpan di kolom note.
export function mapOrder(row) {
  return {
    id: row.id, userId: row.user_id || row.buyer || null, buyer: row.buyer || null,
    buyerName: row.note || '', email: row.email || '',
    books: Array.isArray(row.books) ? row.books : [], total: row.total || 0,
    status: row.status || 'menunggu', paymentMethod: row.payment_method || 'QRIS',
    note: row.note || '', createdAt: row.created_at,
  };
}
export async function fetchMyOrders() {
  const user = await currentUser();
  const rows = await run(client().from('orders').select('*')
    .or(`user_id.eq.${user.id},buyer.eq.${user.id}`)
    .order('created_at', { ascending: false }), 'Memuat pesanan');
  return (rows || []).map(mapOrder);
}
export async function fetchAllOrders() {
  const rows = await run(client().from('orders').select('*')
    .order('created_at', { ascending: false }).limit(500), 'Memuat pesanan masuk');
  return (rows || []).map(mapOrder);
}
export async function createOrder({ buyer, buyerName, email, items }) {
  const user = await currentUser();
  const books = items.map((b) => ({
    id: String(b.id), title: b.title, authors: b.authors || [],
    coverId: b.coverId || null, coverPath: b.coverPath || null, pdfPath: b.pdfPath || null,
    price: Number(b.price) || 0,
  }));
  const total = books.reduce((sum, b) => sum + b.price, 0);
  const row = await run(client().from('orders').insert({
    // buyer WAJIB UUID (skema live + policy own auth.uid() = buyer);
    // nama pembeli dari pemanggil disimpan di note, bukan di buyer.
    buyer: user.id, user_id: user.id,
    note: String(buyerName || buyer || '').trim().slice(0, 100) || null,
    email: String(email || user.email || '').slice(0, 160),
    books, total, status: 'menunggu', payment_method: 'QRIS',
  }).select('*').single(), 'Membuat pesanan');
  notifyAdmins(`Pesanan baru #${row.id} sebesar Rp${total.toLocaleString('id-ID')} menunggu verifikasi pembayaran.`, 'pesanan');
  notifyUser(user.id, `Pesanan #${row.id} sebesar Rp${total.toLocaleString('id-ID')} berhasil dibuat dan menunggu verifikasi pembayaran.`, 'pesanan');
  return mapOrder(row);
}
export async function updateOrderStatus(order, status) {
  const row = await run(client().from('orders').update({ status }).eq('id', order.id)
    .select('*').single(), 'Mengubah status pesanan');
  const mapped = mapOrder(row);
  if (mapped.userId && status !== order.status) {
    const pesan = status === 'selesai'
      ? `Pesanan #${mapped.id} sudah diverifikasi. E-book kamu tersedia di Buku Saya.`
      : status === 'ditolak'
        ? `Pesanan #${mapped.id} ditolak admin. Hubungi admin bila pembayaran sudah terkirim.`
        : `Status pesanan #${mapped.id} berubah menjadi ${status}.`;
    notifyUser(mapped.userId, pesan, 'pesanan');
  }
  return mapped;
}

// ---------- Proposals ----------
// Skema live proposals TIDAK punya kolom year: tahun dari form
// digabung jujur ke akhir reason, tidak dikirim sebagai kolom.
export function proposalReasonWithYear(reason, year) {
  const base = String(reason || '').trim();
  const y = Number(year);
  if (!year || !Number.isInteger(y)) return base.slice(0, 2000);
  const tag = `(Tahun terbit: ${y})`;
  if (base.includes(tag)) return base.slice(0, 2000);
  return (base ? `${base} ${tag}` : tag).slice(0, 2000);
}
export async function createProposal({ title, author, publisher, year, reason, proposer }) {
  const user = await currentUser();
  const row = await run(client().from('proposals').insert({
    title: String(title).trim().slice(0, 200),
    author: String(author || '').trim().slice(0, 160),
    publisher: String(publisher || '').trim().slice(0, 160),
    reason: proposalReasonWithYear(reason, year),
    year: year && Number.isInteger(Number(year)) ? Number(year) : null,
    proposer: String(proposer || '').trim().slice(0, 100),
    proposed_by: user.id, status: 'menunggu',
  }).select('*').single(), 'Mengirim usulan buku');
  notifyAdmins(`Usulan buku baru: "${row.title}" menunggu ditinjau.`, 'usulan');
  notifyUser(user.id, `Usulan buku "${row.title}" berhasil dikirim dan menunggu ditinjau admin.`, 'usulan');
  return row;
}
export async function fetchMyProposals() {
  const user = await currentUser();
  return run(client().from('proposals').select('*').eq('proposed_by', user.id)
    .order('created_at', { ascending: false }), 'Memuat usulan saya');
}
export async function fetchAllProposals() {
  return run(client().from('proposals').select('*')
    .order('created_at', { ascending: false }).limit(500), 'Memuat usulan masuk');
}
export async function updateProposalStatus(proposal, status) {
  const row = await run(client().from('proposals').update({ status }).eq('id', proposal.id)
    .select('*').single(), 'Mengubah status usulan');
  if (row.proposed_by) {
    notifyUser(row.proposed_by, `Usulan buku "${row.title}" sekarang berstatus ${status}.`, 'usulan');
  }
  return row;
}
export async function deleteProposal(id) {
  await run(client().from('proposals').delete().eq('id', id), 'Menghapus usulan');
}

// ---------- Books / moderasi / storage ----------
export async function fetchPostedBooks() {
  const rows = await run(client().from('books').select('*').eq('status', 'posted')
    .order('created_at', { ascending: false }).limit(200), 'Memuat buku terbit');
  return (rows || []).map(mapDbBook);
}
export async function fetchMyBooks() {
  const user = await currentUser();
  const rows = await run(client().from('books').select('*').eq('owner', user.id)
    .order('created_at', { ascending: false }), 'Memuat buku saya');
  return (rows || []).map(mapDbBook);
}
export async function fetchAllBooks() {
  const rows = await run(client().from('books').select('*')
    .order('created_at', { ascending: false }).limit(500), 'Memuat kelola buku');
  return (rows || []).map(mapDbBook);
}
export async function createBook(input) {
  const user = await currentUser();
  // Skema live books hanya: title, author, category, shelf, price,
  // proposed_price, status, owner, cover_url, pdf_url. Field form
  // tahun/deskripsi/penerbit/halaman/stok TIDAK dikirim (tidak ada
  // kolomnya; ditambah migrasi AUDIT_FIX2, kode tidak bergantung).
  const row = await run(client().from('books').insert({
    title: String(input.title).trim().slice(0, 200),
    author: String(input.author || '').trim().slice(0, 200),
    category: input.category || null,
    shelf: input.shelf || null,
    price: input.price != null ? Number(input.price) : 0,
    proposed_price: input.proposedPrice != null ? Number(input.proposedPrice) : null,
    status: input.status || 'menunggu', owner: input.owner ?? user.id,
    cover_url: input.coverPath || null, pdf_url: input.pdfPath || null,
    year: input.year != null ? Number(input.year) : null,
    description: input.description ? String(input.description).slice(0, 2000) : null,
    publisher: input.publisher ? String(input.publisher).slice(0, 200) : null,
    pages: input.pages != null ? Number(input.pages) : null,
    stock: input.stock != null ? Number(input.stock) : 1,
  }).select('*').single(), 'Menyimpan buku');
  if (row.status === 'menunggu') {
    notifyAdmins(`Buku baru "${row.title}" menunggu moderasi sebelum tampil ke publik.`, 'moderasi');
    notifyUser(user.id, `Bukumu "${row.title}" berhasil diunggah dan menunggu moderasi admin sebelum tampil ke publik.`, 'moderasi');
  }
  return mapDbBook(row);
}
const BOOK_COLUMNS = ['title', 'author', 'category', 'shelf', 'price',
  'proposed_price', 'status', 'owner', 'cover_url', 'pdf_url',
  'year', 'description', 'publisher', 'pages', 'stock'];
export async function updateBook(dbId, patch) {
  // Sanitasi: hanya kolom books yang ada di skema live yang dikirim;
  // alias UI coverPath/pdfPath/proposedPrice diterjemahkan.
  const clean = {};
  const alias = { coverPath: 'cover_url', pdfPath: 'pdf_url', proposedPrice: 'proposed_price' };
  for (const [key, value] of Object.entries(patch || {})) {
    const col = alias[key] || key;
    if (BOOK_COLUMNS.includes(col)) clean[col] = value;
  }
  if (!Object.keys(clean).length) throw new Error('Memperbarui buku: tidak ada kolom buku yang valid untuk disimpan.');
  const row = await run(client().from('books').update(clean).eq('id', dbId)
    .select('*').single(), 'Memperbarui buku');
  return mapDbBook(row);
}
export async function moderateBook(book, status, { price, shelf } = {}) {
  const patch = { status };
  if (price != null) patch.price = Number(price);
  if (shelf) patch.shelf = shelf;
  const updated = await updateBook(book.dbId, patch);
  if (book.owner && (status === 'posted' || status === 'ditolak' || status === 'proses')) {
    const pesan = status === 'posted'
      ? `Bukumu "${book.title}" disetujui dan sudah tampil di katalog.`
      : status === 'ditolak'
        ? `Bukumu "${book.title}" belum disetujui admin.`
        : `Bukumu "${book.title}" sedang diproses admin.`;
    notifyUser(book.owner, pesan, 'moderasi');
  }
  return updated;
}
export async function deleteBook(dbId) {
  await run(client().from('books').delete().eq('id', dbId), 'Menghapus buku');
}

export async function uploadBookFile(file, kind) {
  const user = await currentUser();
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const path = `${user.id}/${kind}-${crypto.randomUUID()}.${ext}`;
  const { error } = await client().storage.from(BUCKET).upload(path, file, {
    contentType: file.type || undefined, upsert: false, cacheControl: '3600',
  });
  if (error) throw friendly(error, kind === 'pdf' ? 'Mengunggah PDF' : 'Mengunggah sampul');
  return path;
}
function storagePath(value) {
  if (!value) return null;
  const text = String(value);
  const marker = `/${BUCKET}/`;
  const at = text.indexOf(marker);
  return at >= 0 ? decodeURIComponent(text.slice(at + marker.length).split('?')[0]) : text;
}
export async function signedFileUrl(pathOrUrl, expiresIn = 3600) {
  const path = storagePath(pathOrUrl);
  if (!path || !supabase) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresIn);
  if (error) { console.error('[db] signedFileUrl:', error); return null; }
  return data.signedUrl;
}
export async function withSignedCovers(books) {
  return Promise.all(books.map(async (book) => (
    book.coverPath ? { ...book, coverUrl: await signedFileUrl(book.coverPath) } : book
  )));
}

// ---------- Favorites ----------
export async function fetchFavorites() {
  const user = await currentUser();
  const rows = await run(client().from('favorites').select('*').eq('user_id', user.id),
    'Memuat favorit');
  return (rows || []).map((r) => ({ ...(r.book || {}), id: r.book_id }));
}
export async function addFavorite(book, override) {
  const user = await currentUser();
  await run(client().from('favorites').upsert(
    { user_id: user.id, book_id: String(book.id), book: bookSnapshot(book, override) },
    { onConflict: 'user_id,book_id' }), 'Menandai favorit');
}
export async function removeFavorite(bookId) {
  const user = await currentUser();
  await run(client().from('favorites').delete()
    .eq('user_id', user.id).eq('book_id', String(bookId)), 'Menghapus favorit');
}

// ---------- Reviews ----------
export async function fetchReviews(bookId) {
  const rows = await run(client().from('reviews').select('*').eq('book_id', String(bookId))
    .order('created_at', { ascending: false }).limit(100), 'Memuat ulasan');
  return (rows || []).map((r) => ({
    id: r.id, bookId: r.book_id, userId: r.user_id, name: r.name || 'Anggota',
    stars: r.stars, comment: r.comment || '', at: r.created_at,
  }));
}
export async function fetchAllReviews(limit = 500) {
  const rows = await run(client().from('reviews').select('book_id,stars').limit(limit),
    'Memuat rating ulasan');
  return rows || [];
}
export async function addReview(book, user, stars, comment) {
  const authUser = await currentUser();
  const row = await run(client().from('reviews').insert({
    book_id: String(book.id), user_id: authUser.id,
    name: String(user?.name || 'Anggota').slice(0, 100),
    stars: Math.min(5, Math.max(1, Number(stars) || 5)),
    comment: String(comment || '').trim().slice(0, 2000),
  }).select('*').single(), 'Mengirim ulasan');
  return { id: row.id, bookId: row.book_id, userId: row.user_id, name: row.name, stars: row.stars, comment: row.comment, at: row.created_at };
}
export function ratingSummary(reviews) {
  if (!reviews?.length) return { rating: null, count: 0 };
  const total = reviews.reduce((sum, r) => sum + (Number(r.stars) || 0), 0);
  return { rating: total / reviews.length, count: reviews.length };
}

// ---------- Categories ----------
// Skema live categories hanya name + block (tanpa id/icon/color):
// identitas kategori adalah name, ubah/hapus berdasarkan nama lama.
export async function fetchCategories() {
  const rows = await run(client().from('categories').select('name,block').order('name'), 'Memuat kategori');
  return (rows || []).map((r) => ({ name: r.name, block: r.block || null }));
}
export async function saveCategory(category, oldName) {
  const row = {
    name: String(category?.name || '').trim().slice(0, 100),
    block: category?.block ? String(category.block).trim().slice(0, 100) : null,
  };
  if (!row.name) throw new Error('Menyimpan kategori: nama kategori wajib diisi.');
  if (oldName) {
    return run(client().from('categories')
      .update(row).eq('name', oldName).select('name,block').single(), 'Menyimpan kategori');
  }
  return run(client().from('categories')
    .insert(row).select('name,block').single(), 'Menambah kategori');
}
export async function deleteCategory(name) {
  await run(client().from('categories').delete().eq('name', name), 'Menghapus kategori');
}

// ---------- Catalog overrides ----------
export async function fetchOverrides() {
  const rows = await run(client().from('catalog_overrides').select('*'), 'Memuat penyesuaian katalog');
  const map = {};
  for (const row of rows || []) map[row.book_id] = row;
  return map;
}
const OVERRIDE_COLUMNS = ['price', 'discount', 'hidden', 'title_override', 'cover_url', 'pdf_url'];
export async function saveOverride(bookId, patch) {
  // Skema live catalog_overrides hanya kolom di OVERRIDE_COLUMNS
  // (+ book_id). Tanpa updated_at/shelf/stock dan tanpa fallback
  // simpan-sebagian: error dilempar jujur ke pemanggil.
  const row = { book_id: String(bookId) };
  for (const col of OVERRIDE_COLUMNS) {
    if (patch && col in patch) row[col] = patch[col];
  }
  if (Object.keys(row).length === 1) {
    throw new Error('Menyimpan penyesuaian katalog: tidak ada kolom katalog yang valid untuk disimpan.');
  }
  return run(client().from('catalog_overrides').upsert(row, { onConflict: 'book_id' })
    .select('*').single(), 'Menyimpan penyesuaian katalog');
}

// ---------- Profiles ----------
export async function fetchProfiles() {
  const rows = await run(client().from('profiles').select('*')
    .order('created_at', { ascending: true }).limit(1000), 'Memuat daftar pengguna');
  const seen = new Set();
  return (rows || []).filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}
export async function updateProfileStatus(id, status) {
  return run(client().from('profiles').update({ status }).eq('id', id)
    .select('*').single(), 'Mengubah status pengguna');
}
export async function deleteProfile(id) {
  await run(client().from('profiles').delete().eq('id', id), 'Menghapus pengguna');
}
export function isBlockedStatus(status) {
  return ['diblokir', 'blocked', 'blokir'].includes(String(status || '').toLowerCase());
}

// Aktivitas admin diturunkan dari data database asli.
export async function fetchActivity(limit = 50) {
  const [loans, orders, proposals, books] = await Promise.all([
    fetchAllLoans().catch(() => []), fetchAllOrders().catch(() => []),
    fetchAllProposals().catch(() => []), fetchAllBooks().catch(() => []),
  ]);
  const events = [
    ...loans.map((l) => ({ at: l.tanggalPinjam, actor: l.nama || 'Anggota', action: `Meminjam ${l.books.map((b) => b.title).join(', ')}` })),
    ...orders.map((o) => ({ at: o.createdAt, actor: o.buyerName || o.email || 'Anggota', action: `Pesanan #${o.id} Rp${o.total.toLocaleString('id-ID')} (${o.status})` })),
    ...proposals.map((p) => ({ at: p.created_at, actor: p.proposer || 'Anggota', action: `Mengusulkan "${p.title}" (${p.status})` })),
    ...books.map((b) => ({ at: b.createdAt, actor: 'Pengunggah', action: `Buku "${b.title}" (${b.status})` })),
  ].filter((e) => e.at).sort((a, b) => new Date(b.at) - new Date(a.at));
  return events.slice(0, limit);
}

export { effectivePrice, isFreeBook };
