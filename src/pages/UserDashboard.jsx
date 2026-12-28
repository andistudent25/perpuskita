// ============================================================
// pages/UserDashboard.jsx — dashboard anggota PerpusKita.
// Semua data transaksi berasal dari database (services/db.js
// dan BorrowContext): pinjaman, pesanan, usulan, buku saya,
// favorit, notifikasi, kategori. Tidak ada salinan
// localStorage untuk data transaksi; satu-satunya kunci lokal
// adalah petunjuk tab tujuan dari halaman Produk.
// Upload karya tidak langsung publik: status "menunggu"
// sampai admin menyetujui. Pesanan menunggu = menunggu
// verifikasi pembayaran admin (QRIS manual).
// ============================================================
import { daysRemaining } from '../utils/daysRemaining.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useBorrow } from '../context/BorrowContext.jsx';
import AppDialog from '../components/AppDialog.jsx';
import Book3D from '../components/Book3D.jsx';
import MemberCard from '../components/MemberCard.jsx';
import ProposalPage from './ProposalPage.jsx';
import CartPage from './CartPage.jsx';
import { coverUrl } from '../services/api.js';
import { formatRupiah } from '../services/pricing.js';
import useSettings from '../hooks/useSettings.js';
import {
  fetchMyOrders, updateOrderStatus, fetchMyProposals, fetchMyBooks,
  createBook, uploadBookFile, signedFileUrl, withSignedCovers,
  fetchFavorites, removeFavorite, fetchNotifications,
  markNotificationsRead, deleteAllNotifications, fetchCategories,
  loanFineAmount,
} from '../services/db.js';

const FALLBACK_CATEGORIES = ['Pemrograman', 'Sains', 'Sejarah', 'Fiksi', 'Sastra', 'Koleksi Umum'];
const SECTIONS = ['overview', 'loans', 'proposal', 'mybooks', 'orders', 'upload', 'favorites', 'notifications', 'profile', 'settings'];

const STATUS_LABEL = {
  menunggu: 'Menunggu',
  proses: 'Diproses admin',
  posted: 'Tampil publik',
  disetujui: 'Disetujui',
  diterima: 'Diterima',
  ditolak: 'Ditolak',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};
const statusLabel = (s) => STATUS_LABEL[String(s || '').toLowerCase()]
  || (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '-');
const moderationLabel = (s) => (s === 'menunggu' ? 'Menunggu moderasi' : statusLabel(s));
const orderLabel = (s) => (s === 'menunggu' ? 'Menunggu verifikasi admin' : statusLabel(s));

function fmtDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}
function fmtDateTime(value) {
  if (!value) return '-';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}
// Error db.js/AuthContext sudah Bahasa Indonesia; yang tidak
// dikenal diganti pesan umum agar tidak tampil mentah.
function safeMessage(error, fallback) {
  const msg = String(error?.message || '');
  return /database|koneksi|izin|masuk|gagal|wajib|tidak|kata sandi|profil|foto|format|ukuran|sesi|pinjam|pesanan|usulan|buku|favorit|notifikasi|kategori|mengunggah|menyimpan|memuat|menghapus|mengubah|menandai|mengirim/i.test(msg)
    ? msg : fallback;
}
function bookCover(book, size = 'M') {
  return book?.coverUrl || book?.cover || book?.coverData || coverUrl(book?.coverId, size) || null;
}
function authorsOf(book) {
  if (Array.isArray(book?.authors) && book.authors.length) return book.authors.join(', ');
  return book?.author || 'Penulis tidak diketahui';
}

function TabState({ loading, error, onRetry, emptyText }) {
  if (loading) return <p className="admin-sub" role="status">Memuat data dari database…</p>;
  if (error) {
    return (
      <p className="form-error" role="alert">
        {error}{' '}
        {onRetry && <button type="button" className="btn btn-ghost" onClick={onRetry}>Coba Lagi</button>}
      </p>
    );
  }
  if (emptyText) return <p className="admin-sub">{emptyText}</p>;
  return null;
}

export default function UserDashboard({ onNavigate, onToast, onOpenBook }) {
  const { user, logout, updateProfile, changePassword } = useAuth();
  const borrow = useBorrow();
  const loans = borrow.loans || [];
  const items = borrow.items || [];
  const loansLoading = Boolean(borrow.loansLoading ?? borrow.loading);
  const loansError = borrow.loansError || borrow.error || '';

  const [section, setSection] = useState(() => {
    const target = localStorage.getItem('perpuskita-dashboard-section');
    return SECTIONS.includes(target) ? target : 'overview';
  });
  useEffect(() => { localStorage.removeItem('perpuskita-dashboard-section'); }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [readingBook, setReadingBook] = useState(null);

  // --- Data database per tab: { data, loading, error } ---
  const [orders, setOrders] = useState([]);
  const [ebooks, setEbooks] = useState([]);
  const [ordersState, setOrdersState] = useState({ loading: true, error: '' });
  const [proposals, setProposals] = useState([]);
  const [proposalsState, setProposalsState] = useState({ loading: true, error: '' });
  const [myBooks, setMyBooks] = useState([]);
  const [myBooksState, setMyBooksState] = useState({ loading: true, error: '' });
  const [favorites, setFavorites] = useState([]);
  const [favoritesState, setFavoritesState] = useState({ loading: true, error: '' });
  const [notifications, setNotifications] = useState([]);
  const [notifState, setNotifState] = useState({ loading: true, error: '' });
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [categoryNote, setCategoryNote] = useState('');

  const loadOrders = useCallback(async () => {
    setOrdersState({ loading: true, error: '' });
    try {
      const rows = await fetchMyOrders();
      setOrders(rows);
      const bought = rows.filter((o) => o.status === 'selesai')
        .flatMap((o) => (o.books || []).map((b, i) => ({ ...b, key: `${o.id}-${b.id}-${i}`, orderId: o.id })));
      setEbooks(await withSignedCovers(bought));
      setOrdersState({ loading: false, error: '' });
    } catch (error) {
      setOrdersState({ loading: false, error: safeMessage(error, 'Pesanan gagal dimuat. Coba lagi sebentar.') });
    }
  }, []);
  const loadProposals = useCallback(async () => {
    setProposalsState({ loading: true, error: '' });
    try {
      setProposals(await fetchMyProposals());
      setProposalsState({ loading: false, error: '' });
    } catch (error) {
      setProposalsState({ loading: false, error: safeMessage(error, 'Usulan saya gagal dimuat. Coba lagi sebentar.') });
    }
  }, []);
  const loadMyBooks = useCallback(async () => {
    setMyBooksState({ loading: true, error: '' });
    try {
      setMyBooks(await withSignedCovers(await fetchMyBooks()));
      setMyBooksState({ loading: false, error: '' });
    } catch (error) {
      setMyBooksState({ loading: false, error: safeMessage(error, 'Buku saya gagal dimuat. Coba lagi sebentar.') });
    }
  }, []);
  const loadFavorites = useCallback(async () => {
    setFavoritesState({ loading: true, error: '' });
    try {
      setFavorites(await withSignedCovers(await fetchFavorites()));
      setFavoritesState({ loading: false, error: '' });
    } catch (error) {
      setFavoritesState({ loading: false, error: safeMessage(error, 'Favorit gagal dimuat. Coba lagi sebentar.') });
    }
  }, []);
  const loadNotifications = useCallback(async () => {
    setNotifState({ loading: true, error: '' });
    try {
      setNotifications(await fetchNotifications());
      setNotifState({ loading: false, error: '' });
    } catch (error) {
      setNotifState({ loading: false, error: safeMessage(error, 'Notifikasi gagal dimuat. Coba lagi sebentar.') });
    }
  }, []);
  const loadCategories = useCallback(async () => {
    try {
      const rows = await fetchCategories();
      const names = (rows || []).map((r) => (typeof r === 'string' ? r : r?.name)).filter(Boolean);
      if (names.length) {
        setCategories(names);
        setCategoryNote('');
      } else {
        setCategories(FALLBACK_CATEGORIES);
        setCategoryNote('Kategori di database masih kosong, memakai daftar bawaan sementara.');
      }
    } catch {
      setCategories(FALLBACK_CATEGORIES);
      setCategoryNote('Kategori dari database belum bisa dimuat, memakai daftar bawaan sementara.');
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    loadOrders(); loadProposals(); loadMyBooks();
    loadFavorites(); loadNotifications(); loadCategories();
  }, [user?.id, loadOrders, loadProposals, loadMyBooks, loadFavorites, loadNotifications, loadCategories]);

  const unreadCount = notifications.filter((n) => n.status === 'unread').length;

  // Masuk tab = data dimuat ulang dari database, supaya perubahan
  // dari halaman lain (checkout, favorit, moderasi admin) terlihat.
  const firstSectionRef = useRef(true);
  useEffect(() => {
    if (firstSectionRef.current) { firstSectionRef.current = false; return; }
    if (section === 'orders' || section === 'mybooks' || section === 'overview') loadOrders();
    if (section === 'mybooks') loadMyBooks();
    if (section === 'proposal') loadProposals();
    if (section === 'favorites' || section === 'overview') loadFavorites();
    if (section === 'notifications') loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  // Tab notifikasi dibuka: tandai yang belum dibaca sebagai dibaca.
  const markingRef = useRef(false);
  useEffect(() => {
    if (section !== 'notifications' || markingRef.current) return;
    const unreadIds = notifications.filter((n) => n.status === 'unread').map((n) => n.id);
    if (!unreadIds.length) return;
    markingRef.current = true;
    markNotificationsRead(unreadIds)
      .then(() => setNotifications((prev) => prev.map((n) => (unreadIds.includes(n.id) ? { ...n, status: 'read' } : n))))
      .catch((error) => onToast(safeMessage(error, 'Notifikasi belum bisa ditandai dibaca.')))
      .finally(() => { markingRef.current = false; });
  }, [section, notifications, onToast]);

  const activeLoans = useMemo(() => loans.filter((l) => !l.returned), [loans]);
  const returnedLoans = useMemo(() => loans.filter((l) => l.returned), [loans]);
  const totalFine = useMemo(() => loans.reduce((sum, l) => sum + loanFineAmount(l), 0), [loans]);
  const memberNo = 'PK-' + Math.abs([...String(user?.email || user?.id || '')]
    .reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)).toString().padStart(8, '0').slice(0, 8);

  async function openPdf(path) {
    if (!path) { onToast('File PDF buku ini belum tersedia.'); return; }
    const url = await signedFileUrl(path);
    if (!url) { onToast('Tautan PDF belum bisa dibuat. Coba lagi sebentar.'); return; }
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  async function handleLogout() {
    try {
      await logout();
      onToast('Sudah keluar. Sampai jumpa 👋');
      onNavigate('home');
    } catch (error) {
      onToast(safeMessage(error, 'Tidak dapat mengakhiri sesi. Silakan coba lagi.'));
    }
  }

  if (!user) {
    return (
      <main className="container page-enter narrow">
        <h1>Dashboard Anggota</h1>
        <p className="admin-sub">Masuk terlebih dahulu untuk melihat dashboard kamu.</p>
        <button type="button" className="btn btn-primary" onClick={() => onNavigate('login')}>Masuk</button>
      </main>
    );
  }

  const stats = [
    ['Pinjaman aktif', loansLoading ? '…' : activeLoans.length],
    ['E-book terbeli', ordersState.loading ? '…' : ebooks.length],
    ['Pesanan saya', ordersState.loading ? '…' : orders.length],
    ['Favorit', favoritesState.loading ? '…' : favorites.length],
    ['Denda berjalan', loansLoading ? '…' : formatRupiah(totalFine)],
  ];
  const MENU = [
    ['overview', 'Ringkasan Saya'],
    ['loans', 'Daftar Pinjam'],
    ['proposal', 'Usulan Buku'],
    ['mybooks', 'Buku Saya'],
    ['orders', 'Pesanan Saya'],
    ['upload', 'Jual Karya'],
    ['favorites', 'Favorit'],
    ['profile', 'Profil & Kartu Anggota'],
    ['settings', 'Pengaturan Akun'],
  ];

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar user-sidebar ${menuOpen ? 'user-menu-open' : ''}`}>
        <div className="admin-brand"><img src="/logo-perpuskita.svg" alt="Logo PerpusKita" width="30" height="30" /> <span>Perpus<em>Kita</em></span></div>
        <button type="button" className="user-menu-toggle btn btn-ghost" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>Menu dashboard</button>
        <div className="admin-profile-chip">
          {user.photo ? <img src={user.photo} alt="Foto profil" /> : <span className="admin-avatar-fallback">◉</span>}
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
            <small className="admin-role">ANGGOTA</small>
          </div>
        </div>
        <button type="button" className="admin-notif-btn" onClick={() => { setSection('notifications'); setMenuOpen(false); }}>
          Notifikasi{unreadCount ? ` (${unreadCount})` : ''}
        </button>
        <nav className="admin-menu" aria-label="Menu user">
          {MENU.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={section === key ? 'admin-menu-active' : ''}
              onClick={() => { setSection(key); setMenuOpen(false); }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-foot">
          <button type="button" onClick={() => onNavigate('home')}>Jelajahi Beranda</button>
          <button type="button" onClick={handleLogout}>➜ Keluar</button>
        </div>
      </aside>

      <main className="admin-main">
        {section === 'overview' && (
          <>
            <h1>Halo, {user.name.split(' ')[0]}</h1>
            <section className="admin-stats">
              {stats.map(([label, value]) => (
                <article key={label} className="admin-stat-card">
                  <strong>{value}</strong>
                  <span>{label}</span>
                </article>
              ))}
            </section>
            {(loansError || ordersState.error || favoritesState.error) && (
              <p className="form-error" role="alert">
                Sebagian angka belum bisa dimuat dari database.
                {' '}<button type="button" className="btn btn-ghost" onClick={() => { loadOrders(); loadFavorites(); borrow.refreshLoans?.(); }}>Coba Lagi</button>
              </p>
            )}
            <h2>Pinjaman Berjalan</h2>
            <TabState loading={loansLoading} error={loansError ? safeMessage({ message: loansError }, 'Pinjaman gagal dimuat.') : ''} onRetry={() => borrow.refreshLoans?.()} />
            {!loansLoading && !loansError && (activeLoans.length === 0 ? (
              <p className="admin-sub">Belum ada pinjaman aktif. Jelajahi Produk atau Perpustakaan 3D untuk meminjam.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}><table className="admin-table overview-loans-table" style={{ tableLayout: 'fixed' }}><colgroup><col style={{ width: '44px' }} /><col /><col style={{ width: '150px' }} /><col style={{ width: '140px' }} /></colgroup>
                <thead><tr><th>No</th><th>Buku</th><th>Tanggal Kembali</th><th>Status</th></tr></thead>
                <tbody>{activeLoans.map((l, i) => {
                  const late = daysRemaining(l.tanggalKembali) < 0;
                  return (
                    <tr key={l.id}><td style={{ textAlign: 'center' }}>{i + 1}</td><td>{(l.books || []).map((b) => b.title).join(', ')}</td><td>{fmtDate(l.tanggalKembali)}</td><td>{late ? 'Terlambat' : 'Berjalan'}</td></tr>
                  );
                })}</tbody>
              </table></div>
            ))}
          </>
        )}

        {section === 'loans' && (
          <LoansSection
            borrow={borrow} loans={loans} activeLoans={activeLoans} returnedLoans={returnedLoans}
            items={items} loading={loansLoading} error={loansError}
            user={user} memberNo={memberNo} onNavigate={onNavigate} onToast={onToast}
          />
        )}

        {section === 'proposal' && (
          <>
            <ProposalPage onToast={onToast} onCreated={loadProposals} />
            <h2>Usulan Saya</h2>
            <TabState {...proposalsState} onRetry={loadProposals}
              emptyText={!proposalsState.loading && !proposalsState.error && proposals.length === 0 ? 'Belum ada usulan terkirim atas namamu.' : ''} />
            {proposals.length > 0 && (
              <div style={{ overflowX: 'auto' }}><table className="admin-table proposals-table">
                <thead><tr><th>No</th><th>Judul Buku</th><th>Penulis</th><th>Tanggal Usulan</th><th>Status</th></tr></thead>
                <tbody>{proposals.map((p, i) => (
                  <tr key={p.id}><td style={{ textAlign: 'center' }}>{i + 1}</td><td>{p.title}</td><td>{p.author || '-'}</td><td>{fmtDate(p.created_at)}</td><td>{statusLabel(p.status)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
          </>
        )}

        {section === 'mybooks' && (
          <>
            <h1>Buku Saya</h1>
            <h2>Karya Saya</h2>
            <TabState {...myBooksState} onRetry={loadMyBooks}
              emptyText={!myBooksState.loading && !myBooksState.error && myBooks.length === 0 ? 'Belum ada karya yang kamu unggah. Pakai tab Jual Karya untuk mengunggah.' : ''} />
            {myBooks.length > 0 && (
              <div style={{ overflowX: 'auto' }}><table className="admin-table mybooks-table">
                <thead><tr><th style={{ textAlign: 'center', width: '48px' }}>No</th><th>Judul Buku</th><th>Penulis</th><th>Sampul</th><th>Kategori</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>{myBooks.map((b, i) => (
                  <tr key={b.id}><td style={{ textAlign: 'center' }}>{i + 1}</td><td>{b.title}</td><td>{authorsOf(b)}</td>
                    <td style={{ textAlign: 'center' }}>{bookCover(b, 'S') ? <img loading="lazy" width="36" style={{ display: 'block', margin: '0 auto', borderRadius: '4px' }} src={bookCover(b, 'S')} alt="" /> : '-'}</td>
                    <td>{b.category || '-'}</td>
                    <td>{b.status === 'posted'
                      ? (Number(b.price) > 0 ? formatRupiah(b.price) : 'Gratis')
                      : (Number(b.proposedPrice) > 0 ? `Ajuan ${formatRupiah(b.proposedPrice)}` : 'Ajuan gratis')}</td>
                    <td>{moderationLabel(b.status)}</td>
                    <td style={{ textAlign: 'center' }}>{b.pdfPath
                      ? <button type="button" className="btn btn-ghost" onClick={() => openPdf(b.pdfPath)}>Baca PDF</button>
                      : '-'}</td></tr>
                ))}</tbody>
              </table></div>
            )}
            <h2>E-book Terbeli</h2>
            <TabState {...ordersState} onRetry={loadOrders}
              emptyText={!ordersState.loading && !ordersState.error && ebooks.length === 0 ? 'Belum ada e-book terbeli. E-book muncul di sini setelah pesanan diverifikasi admin.' : ''} />
            {ebooks.length > 0 && (
              <div style={{ overflowX: 'auto' }}><table className="admin-table mybooks-table">
                <thead><tr><th style={{ textAlign: 'center', width: '48px' }}>No</th><th>Judul Buku</th><th>Penulis</th><th>Sampul</th><th>Sumber</th><th>Aksi</th></tr></thead>
                <tbody>{ebooks.map((b, i) => (
                  <tr key={b.key}><td style={{ textAlign: 'center' }}>{i + 1}</td><td>{b.title}</td><td>{authorsOf(b)}</td>
                    <td style={{ textAlign: 'center' }}>{bookCover(b, 'S') ? <img loading="lazy" width="36" style={{ display: 'block', margin: '0 auto', borderRadius: '4px' }} src={bookCover(b, 'S')} alt="" /> : '-'}</td>
                    <td>Pembelian #{b.orderId}</td>
                    <td style={{ textAlign: 'center' }}><span className="admin-user-actions" style={{ justifyContent: 'center', width: '100%' }}>
                      <button type="button" className="btn btn-ghost" onClick={() => setReadingBook(b)}>Baca</button>
                      {b.pdfPath && <button type="button" className="btn btn-ghost" onClick={() => openPdf(b.pdfPath)}>Baca PDF</button>}
                    </span></td></tr>
                ))}</tbody>
              </table></div>
            )}
          </>
        )}

        {readingBook && (
          <AppDialog label="Pembaca buku" onClose={() => setReadingBook(null)}>
            <div className="modal-card reader-modal" style={{ width: 'min(640px,100%)', maxHeight: '85vh', overflowY: 'auto' }}>
              <Book3D book={readingBook} description={readingBook.description || readingBook.desc} autoOpen />
              <div className="modal-actions"><button type="button" className="btn btn-primary" onClick={() => setReadingBook(null)}>Tutup</button></div>
            </div>
          </AppDialog>
        )}

        {section === 'orders' && (
          <OrdersSection
            orders={orders} state={ordersState} onRetry={loadOrders}
            onNavigate={onNavigate} onToast={onToast}
          />
        )}

        {section === 'upload' && (
          <UploadSection
            categories={categories} categoryNote={categoryNote}
            onToast={onToast} onUploaded={loadMyBooks}
          />
        )}

        {section === 'favorites' && (
          <FavoritesSection
            favorites={favorites} state={favoritesState} onRetry={loadFavorites}
            onToast={onToast}
            onOpen={(b) => (onOpenBook ? onOpenBook(b) : setReadingBook(b))}
          />
        )}

        {section === 'notifications' && (
          <NotificationsSection
            notifications={notifications} state={notifState} onRetry={loadNotifications}
            onToast={onToast} onCleared={() => setNotifications([])}
          />
        )}

        {section === 'profile' && (
          <ProfileSection user={user} memberNo={memberNo} updateProfile={updateProfile} onToast={onToast} />
        )}

        {section === 'settings' && (
          <SettingsSection
            user={user} updateProfile={updateProfile} changePassword={changePassword}
            onToast={onToast} onLogout={handleLogout}
          />
        )}
      </main>
    </div>
  );
}

// ---------- Daftar Pinjam: antrean + form + pinjaman DB ----------
function LoansSection({ borrow, activeLoans, returnedLoans, items, loading, error, user, memberNo, onNavigate, onToast }) {
  const settings = useSettings();
  const loanDays = Number(settings.loanDays) || 14;
  const [form, setForm] = useState({ nama: user?.name || '', tanggal: new Date().toISOString().slice(0, 10) });
  const [status, setStatus] = useState('idle'); // idle|sending|success|error
  const [msg, setMsg] = useState('');
  const [lastLoan, setLastLoan] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const sendingRef = useRef(false);

  useEffect(() => {
    if (user?.name) setForm((prev) => (prev.nama ? prev : { ...prev, nama: user.name }));
  }, [user?.name]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (sendingRef.current) return;
    if (!items.length) { setStatus('error'); setMsg('Daftar pinjam masih kosong. Tambahkan buku dari Produk dulu.'); return; }
    if (items.length > 3) { setStatus('error'); setMsg('Maksimal pinjam 3 buku dalam satu pengajuan.'); return; }
    if (!form.nama.trim() || !form.tanggal) { setStatus('error'); setMsg('Nama lengkap dan tanggal pinjam wajib diisi.'); return; }
    sendingRef.current = true;
    setStatus('sending');
    setMsg('');
    try {
      const loan = await borrow.addLoan({
        nama: form.nama.trim(), nim: memberNo, tanggal: form.tanggal, books: items,
      });
      borrow.clearBooks?.();
      setLastLoan(loan && loan.id != null ? {
        ...loan,
        nomor: loan.id,
        nama: loan.nama || form.nama.trim(),
        nim: loan.nim || memberNo,
        books: loan.books?.length ? loan.books : items,
        tanggalKembali: loan.tanggalKembali || new Date(Date.now() + loanDays * 86400000).toISOString(),
      } : null);
      setStatus('success');
      setMsg(loan?.id != null
        ? `Pengajuan peminjaman terkirim. Nomor pinjaman: #${loan.id}. Tunjukkan kartu anggota digital ini ke petugas perpustakaan.`
        : 'Pengajuan peminjaman terkirim. Periksa daftar pinjaman di bawah untuk nomor pinjamanmu.');
      onToast('Pengajuan peminjaman terkirim');
    } catch (err) {
      setStatus('error');
      setMsg(safeMessage(err, 'Pengajuan peminjaman gagal terkirim. Coba lagi sebentar.'));
    } finally {
      sendingRef.current = false;
    }
  }

  async function loanAction(loan, action, successText) {
    if (busyId != null) return;
    setBusyId(loan.id);
    try {
      await action(loan.id);
      onToast(successText);
    } catch (err) {
      onToast(safeMessage(err, 'Aksi pinjaman gagal. Coba lagi sebentar.'));
    } finally {
      setBusyId(null);
    }
  }

  const loanTable = (list, title, emptyText) => (
    <>
      <h2>{title}</h2>
      {list.length === 0 ? <p className="admin-sub">{emptyText}</p> : (
        <div style={{ overflowX: 'auto' }}><table className="admin-table loans-table">
          <thead><tr><th>No</th><th>No. Pinjaman</th><th>Judul Buku</th><th>Tanggal Pinjam</th><th>Tanggal Kembali</th><th>Status</th><th>Denda</th><th>Aksi</th></tr></thead>
          <tbody>{list.map((loan, i) => {
            const fine = loanFineAmount(loan);
            const late = !loan.returned && daysRemaining(loan.tanggalKembali) < 0;
            return (
              <tr key={loan.id}><td style={{ textAlign: 'center' }}>{i + 1}</td><td>#{loan.id}</td>
                <td>{(loan.books || []).map((b) => b.title).join(' · ')}</td>
                <td>{fmtDate(loan.tanggalPinjam)}</td><td>{fmtDate(loan.tanggalKembali)}</td>
                <td>{loan.returned ? 'Sudah dikembalikan' : late ? 'Terlambat' : 'Berjalan'}</td>
                <td>{formatRupiah(fine)}</td>
                <td><span className="admin-user-actions" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                  {!loan.returned && borrow.extendLoan && (
                    <button type="button" className="btn btn-ghost" disabled={loan.diperpanjang || busyId === loan.id}
                      title={loan.diperpanjang ? 'Sudah pernah diperpanjang' : `Perpanjang ${loanDays} hari`}
                      onClick={() => loanAction(loan, borrow.extendLoan, `Pinjaman diperpanjang ${loanDays} hari`)}>
                      Perpanjang
                    </button>
                  )}
                  {!loan.returned && borrow.returnLoan && (
                    <button type="button" className="btn btn-ghost" disabled={busyId === loan.id}
                      onClick={() => loanAction(loan, borrow.returnLoan, 'Buku ditandai sudah dikembalikan')}>
                      Kembalikan
                    </button>
                  )}
                  {loan.returned && '-'}
                </span></td></tr>
            );
          })}</tbody>
        </table></div>
      )}
    </>
  );

  return (
    <>
      <h1>Daftar Pinjam</h1>
      {status === 'success' ? (
        <div className="status-box status-success" role="status">
          <p className="status-emoji" aria-hidden="true">✓</p>
          <h2>Berhasil</h2>
          <p>{msg}</p>
          {lastLoan && <MemberCard loan={lastLoan} />}
          <button type="button" className="btn btn-primary" onClick={() => { setStatus('idle'); setLastLoan(null); }}>
            Kembali ke Daftar Pinjam
          </button>
        </div>
      ) : items.length === 0 ? (
        <>
          <p className="admin-sub">Daftar pinjam masih kosong. Tambahkan buku dari Produk dengan tombol Pinjam.</p>
          <p><button type="button" className="btn btn-primary" onClick={() => onNavigate('cart')}>Lihat Produk</button></p>
        </>
      ) : (
        <div className="borrow-layout">
          <section aria-label="Buku yang akan dipinjam">
            <ul className="borrow-list">
              {items.map((book, i) => (
                <li className="borrow-item" key={book.id} style={{ '--i': i }}>
                  {bookCover(book, 'S')
                    ? <img loading="lazy" src={bookCover(book, 'S')} alt="" className="borrow-cover" />
                    : <span className="borrow-cover borrow-cover-empty" aria-hidden="true" />}
                  <div className="borrow-info">
                    <strong>{book.title}</strong>
                    <span>{authorsOf(book)}</span>
                  </div>
                  <button type="button" className="btn btn-ghost" onClick={() => borrow.removeBook?.(book.id)}
                    aria-label={`Hapus ${book.title} dari daftar pinjam`}>
                    Hapus
                  </button>
                </li>
              ))}
            </ul>
            <p className="book-meta">Total: {items.length} buku (maks. pinjam 3 buku).</p>
          </section>
          <form className="card-form" onSubmit={handleSubmit}>
            <h2>Form Peminjaman</h2>
            <label>Nama lengkap
              <input name="nama" value={form.nama} placeholder="Nama sesuai KTM"
                onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </label>
            <label>Nomor Anggota Perpus
              <input name="nomorAnggota" value={memberNo} readOnly />
            </label>
            <label>Tanggal pinjam
              <input name="tanggal" type="date" value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })} />
            </label>
            {status === 'error' && <p className="form-error" role="alert">{msg}</p>}
            <button type="submit" className="btn btn-primary btn-large" disabled={status === 'sending'}>
              {status === 'sending' ? 'Mengirim…' : 'Ajukan Peminjaman'}
            </button>
          </form>
        </div>
      )}
      <TabState loading={loading} error={error ? safeMessage({ message: error }, 'Pinjaman gagal dimuat.') : ''}
        onRetry={() => borrow.refreshLoans?.()} />
      {!loading && !error && loanTable(activeLoans, 'Pinjaman Aktif', 'Belum ada pinjaman aktif.')}
      {!loading && !error && loanTable(returnedLoans, 'Riwayat Pinjaman', 'Belum ada riwayat pinjaman yang sudah dikembalikan.')}
    </>
  );
}

// ---------- Pesanan Saya: daftar beli + pesanan DB ----------
function OrdersSection({ orders, state, onRetry, onNavigate, onToast }) {
  const [busyId, setBusyId] = useState(null);

  async function cancelOrder(order) {
    if (busyId != null) return;
    setBusyId(order.id);
    try {
      await updateOrderStatus(order, 'dibatalkan');
      onToast(`Pesanan #${order.id} dibatalkan`);
      await onRetry();
    } catch (error) {
      onToast(safeMessage(error, 'Pesanan gagal dibatalkan. Coba lagi sebentar.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <h1>Pesanan Saya</h1>
      <CartPage onNavigate={onNavigate} onToast={onToast} onOrderCreated={onRetry} />
      <h2>Riwayat Pesanan</h2>
      <p><button type="button" className="btn btn-ghost" onClick={onRetry}>Muat Ulang Pesanan</button></p>
      <TabState {...state} onRetry={onRetry}
        emptyText={!state.loading && !state.error && orders.length === 0 ? 'Belum ada pesanan.' : ''} />
      {orders.length > 0 && (
        <div style={{ overflowX: 'auto' }}><table className="admin-table orders-table">
          <thead><tr><th>No</th><th>No. Pesanan</th><th>Judul Buku</th><th>Tanggal</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>{orders.map((o, i) => (
            <tr key={o.id}><td style={{ textAlign: 'center' }}>{i + 1}</td><td>#{o.id}</td>
              <td>{(o.books || []).map((b) => b.title).join(', ')}</td>
              <td>{fmtDateTime(o.createdAt)}</td><td>{formatRupiah(o.total)}</td>
              <td>{orderLabel(o.status)}</td>
              <td style={{ textAlign: 'center' }}>
                {o.status === 'menunggu' && (
                  <button type="button" className="btn btn-ghost" disabled={busyId === o.id}
                    onClick={() => cancelOrder(o)}>
                    {busyId === o.id ? 'Membatalkan…' : 'Batalkan Pesanan'}
                  </button>
                )}
              </td></tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

// ---------- Jual Karya: upload Storage + moderasi ----------
function UploadSection({ categories, categoryNote, onToast, onUploaded }) {
  const [form, setForm] = useState({ title: '', author: '', category: '', year: '', description: '', free: true, price: 50000 });
  const [pdfFile, setPdfFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (categories.length && !categories.includes(form.category)) {
      setForm((prev) => ({ ...prev, category: categories[0] }));
    }
  }, [categories]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (coverPreview) URL.revokeObjectURL(coverPreview); }, [coverPreview]);

  function pickPdf(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024) {
      onToast('PDF harus berformat PDF dan maks 10 MB'); e.target.value = ''; return;
    }
    setPdfFile(file);
  }
  function pickCover(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      onToast('Sampul harus gambar maks 2 MB'); e.target.value = ''; return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  async function submitUpload(e) {
    e.preventDefault();
    if (busy) return;
    if (!form.title.trim() || !form.author.trim()) { setError('Judul dan penulis wajib diisi.'); return; }
    if (!pdfFile) { setError('File e-book (PDF) wajib diunggah.'); return; }
    const proposedPrice = form.free ? 0 : Number(form.price);
    if (!form.free && (!Number.isFinite(proposedPrice) || proposedPrice <= 0)) {
      setError('Harga ajuan harus lebih dari Rp0, atau pilih jenis gratis.'); return;
    }
    const year = form.year.trim() ? Number(form.year) : null;
    if (year != null && (!Number.isInteger(year) || year < 1450 || year > new Date().getFullYear() + 1)) {
      setError('Tahun terbit tidak masuk akal. Periksa kembali.'); return;
    }
    setBusy(true);
    setError('');
    let uploaded = false;
    try {
      const pdfPath = await uploadBookFile(pdfFile, 'pdf');
      uploaded = true;
      const coverPath = coverFile ? await uploadBookFile(coverFile, 'cover') : null;
      await createBook({
        title: form.title.trim(),
        author: form.author.trim(),
        category: form.category || categories[0] || 'Koleksi Umum',
        year,
        description: form.description.trim(),
        price: 0, // harga final ditentukan admin saat menyetujui
        proposedPrice,
        status: 'menunggu',
        pdfPath,
        coverPath,
      });
      setForm({ title: '', author: '', category: categories[0] || '', year: '', description: '', free: true, price: 50000 });
      setPdfFile(null);
      setCoverFile(null);
      setCoverPreview('');
      e.target.reset();
      onToast('Karya terkirim dan menunggu moderasi admin. Belum tampil ke publik.');
      onUploaded?.();
    } catch (err) {
      setError(uploaded
        ? `${safeMessage(err, 'Data buku gagal disimpan.')} File sudah terunggah; coba kirim lagi agar datanya tercatat.`
        : safeMessage(err, 'Karya gagal diunggah. Coba lagi sebentar.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 style={{ textAlign: 'center' }}>Jual Karya</h1>
      <p className="admin-sub" style={{ textAlign: 'center' }}>
        Karya yang kamu unggah tidak langsung tampil ke publik. Admin meninjau dulu,
        lalu memutuskan harga finalnya.
      </p>
      {categoryNote && <p className="admin-sub" role="status">{categoryNote}</p>}
      <form className="admin-form" style={{ maxWidth: '560px', margin: '0 auto' }} onSubmit={submitUpload}>
        <label>Judul buku
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </label>
        <label>Penulis
          <input required value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} />
        </label>
        <label>Kategori
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Tahun terbit (opsional)
          <input type="number" inputMode="numeric" value={form.year} placeholder="Contoh: 2024"
            onChange={(e) => setForm({ ...form, year: e.target.value })} />
        </label>
        <label>Deskripsi (opsional)
          <textarea rows={3} value={form.description} placeholder="Ceritakan isi karyamu secara singkat"
            onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </label>
        <label>Jenis
          <select value={form.free ? 'gratis' : 'berbayar'}
            onChange={(e) => setForm({ ...form, free: e.target.value === 'gratis' })}>
            <option value="gratis">○ Gratis dibaca</option>
            <option value="berbayar">Rp E-book berbayar</option>
          </select>
        </label>
        {!form.free && (
          <label>Ajukan harga yang kamu mau (Rp) — admin yang memutuskan final
            <input type="number" min="1000" step="1000" value={form.price}
              placeholder="Contoh: 75000"
              onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </label>
        )}
        <label>File e-book (PDF) *
          <input type="file" accept="application/pdf" onChange={pickPdf} />
        </label>
        {pdfFile && <p className="admin-sub">PDF: {pdfFile.name}</p>}
        <label>Sampul buku (gambar, opsional)
          <input type="file" accept="image/*" onChange={pickCover} />
        </label>
        {coverPreview && <img src={coverPreview} alt="Pratinjau sampul" style={{ width: 90, borderRadius: 8 }} />}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Mengunggah…' : 'Jual Karya'}
        </button>
      </form>
    </>
  );
}

// ---------- Favorit ----------
function FavoritesSection({ favorites, state, onRetry, onToast, onOpen }) {
  const [busyId, setBusyId] = useState(null);

  async function remove(book) {
    if (busyId != null) return;
    setBusyId(book.id);
    try {
      await removeFavorite(book.id);
      onToast('Dihapus dari favorit');
      await onRetry();
    } catch (error) {
      onToast(safeMessage(error, 'Favorit gagal dihapus. Coba lagi sebentar.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <h1>Favorit</h1>
      <TabState {...state} onRetry={onRetry}
        emptyText={!state.loading && !state.error && favorites.length === 0 ? 'Belum ada favorit.' : ''} />
      {favorites.length > 0 && (
        <section className="product-grid favorites-grid">
          {favorites.map((b) => {
            const free = !(Number(b.price) > 0);
            return (
              <article key={b.id} className="product-card">
                <div className="product-cover">
                  {bookCover(b)
                    ? <img src={bookCover(b)} alt="" loading="lazy" />
                    : <span className="product-cover-empty" />}
                  <span className={`product-badge ${free ? 'product-badge-free' : 'product-badge-paid'}`}>
                    {free ? 'GRATIS' : 'E-BOOK'}
                  </span>
                </div>
                <h3 className="product-title">{b.title}</h3>
                <p className="product-author">
                  {authorsOf(b)}{b.year ? ` · ${b.year}` : ''}
                </p>
                <p className={`product-price ${free ? 'product-price-free' : ''}`}>
                  {free ? 'Gratis dibaca' : formatRupiah(b.price)}
                </p>
                <div className="product-actions">
                  <button type="button" className="btn btn-primary" onClick={() => onOpen(b)}>Baca</button>
                  <button type="button" className="btn btn-ghost" disabled={busyId === b.id} onClick={() => remove(b)}>
                    {busyId === b.id ? 'Menghapus…' : '✕ Hapus'}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}

// ---------- Notifikasi ----------
function NotificationsSection({ notifications, state, onRetry, onToast, onCleared }) {
  const [busy, setBusy] = useState(false);

  async function clearAll() {
    if (busy || !notifications.length) return;
    setBusy(true);
    try {
      await deleteAllNotifications();
      onCleared();
      onToast('Semua notifikasi dihapus');
    } catch (error) {
      onToast(safeMessage(error, 'Notifikasi gagal dihapus. Coba lagi sebentar.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Notifikasi</h1>
      <button type="button" className="btn btn-ghost" style={{ margin: '0 0 1rem' }}
        disabled={busy || notifications.length === 0} onClick={clearAll}>
        {busy ? 'Menghapus…' : 'Hapus Semua Pesan'}
      </button>
      <TabState {...state} onRetry={onRetry} />
      {!state.loading && !state.error && (
        <div style={{ overflowX: 'auto' }}><table className="admin-table notifications-table" style={{ tableLayout: 'fixed', width: '100%' }}>
          <thead><tr><th>Pesan</th><th>Tanggal</th><th>Status</th></tr></thead>
          <tbody>
            {notifications.length === 0
              ? <tr><td>Tidak ada notifikasi.</td><td>-</td><td>-</td></tr>
              : notifications.map((n) => (
                <tr key={n.id}>
                  <td style={{ textAlign: 'left', verticalAlign: 'middle' }}>{n.message}</td>
                  <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>{fmtDateTime(n.created_at)}</td>
                  <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>{n.status === 'unread' ? 'Baru' : 'Dibaca'}</td>
                </tr>
              ))}
          </tbody>
        </table></div>
      )}
    </section>
  );
}

// ---------- Profil & Kartu Anggota ----------
function ProfileSection({ user, memberNo, updateProfile, onToast }) {
  const [busy, setBusy] = useState(false);
  const qrData = encodeURIComponent(`PerpusKita|anggota|${memberNo}|${user.name}|${user.email}`);

  function onPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      onToast('Foto profil harus gambar maks 2 MB'); return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      try {
        await updateProfile({ photo: reader.result });
        onToast('Foto profil diperbarui 📸');
      } catch (error) {
        onToast(safeMessage(error, 'Foto profil gagal diperbarui. Coba lagi sebentar.'));
      } finally {
        setBusy(false);
      }
    };
    reader.onerror = () => onToast('Foto gagal dibaca. Coba file lain.');
    reader.readAsDataURL(file);
  }

  return (
    <>
      <h1>Profil & Kartu Anggota</h1>
      <div className="user-profile-grid">
        <section className="admin-profile-card">
          {user.photo
            ? <img className="admin-profile-photo" src={user.photo} alt="Foto profil" />
            : <span className="admin-profile-photo admin-avatar-fallback">◉</span>}
          <label className="btn btn-primary">
            {busy ? 'Mengunggah…' : '📸 Ganti Foto Profil'}
            <input type="file" accept="image/*" hidden disabled={busy} onChange={onPhoto} />
          </label>
          <p><strong>{user.name}</strong></p>
          <p className="admin-sub">{user.email} · anggota</p>
          <p className="admin-sub">No. Anggota: {memberNo}</p>
          <p className="admin-sub">Ubah nama dan kata sandi lewat tab Pengaturan Akun.</p>
        </section>
        <section className="member-digital-card">
          <p className="auth-kicker">Kartu Anggota</p>
          <h2>PerpusKita</h2>
          <p><strong>{user.name}</strong><br />{user.email}<br />No. Anggota: {memberNo}</p>
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${qrData}`}
            alt="QR kartu anggota" width="150" height="150"
          />
          <small>Tunjukkan QR ini ke petugas sirkulasi.</small>
        </section>
      </div>
    </>
  );
}

// ---------- Pengaturan Akun ----------
function SettingsSection({ user, updateProfile, changePassword, onToast, onLogout }) {
  const [profileName, setProfileName] = useState(user.name || '');
  const [passwords, setPasswords] = useState({ old: '', next: '', confirm: '' });
  const [busy, setBusy] = useState('');

  useEffect(() => { setProfileName(user.name || ''); }, [user.name]);

  async function saveName(e) {
    e.preventDefault();
    const name = profileName.trim();
    if (!name) { onToast('Nama tidak boleh kosong.'); return; }
    if (name === user.name) { onToast('Nama masih sama seperti sebelumnya.'); return; }
    setBusy('name');
    try {
      await updateProfile({ name });
      onToast('Profil disimpan ✓');
    } catch (error) {
      onToast(safeMessage(error, 'Profil gagal diperbarui. Coba lagi sebentar.'));
    } finally {
      setBusy('');
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    if (!passwords.old || !passwords.next || !passwords.confirm) {
      onToast('Kata sandi lama, baru, dan konfirmasi wajib diisi.'); return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{10,}$/.test(passwords.next)) {
      onToast('Kata sandi baru minimal 10 karakter, mengandung huruf dan angka.'); return;
    }
    if (passwords.next !== passwords.confirm) {
      onToast('Konfirmasi kata sandi baru tidak sama.'); return;
    }
    if (passwords.next === passwords.old) {
      onToast('Kata sandi baru harus berbeda dari kata sandi lama.'); return;
    }
    setBusy('password');
    try {
      await changePassword({ currentPassword: passwords.old, newPassword: passwords.next });
      setPasswords({ old: '', next: '', confirm: '' });
      onToast('Kata sandi berhasil diperbarui.');
    } catch (error) {
      onToast(safeMessage(error, 'Kata sandi gagal diperbarui. Coba lagi sebentar.'));
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <h1>Pengaturan Akun</h1>
      <form className="admin-form" style={{ maxWidth: '560px' }} onSubmit={saveName}>
        <h2>Ubah Nama</h2>
        <label>Nama
          <input value={profileName} onChange={(e) => setProfileName(e.target.value)} />
        </label>
        <p className="admin-sub">{user.email} · anggota</p>
        <button type="submit" className="btn btn-primary" disabled={busy === 'name'}>
          {busy === 'name' ? 'Menyimpan…' : 'Simpan Profil'}
        </button>
      </form>
      <hr className="admin-divider" />
      <form className="admin-form" style={{ maxWidth: '560px' }} onSubmit={savePassword}>
        <h2>Ganti Kata Sandi</h2>
        <label>Kata sandi lama
          <input type="password" autoComplete="current-password" value={passwords.old}
            onChange={(e) => setPasswords({ ...passwords, old: e.target.value })} />
        </label>
        <label>Kata sandi baru
          <input type="password" autoComplete="new-password" value={passwords.next}
            onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} />
        </label>
        <label>Konfirmasi kata sandi baru
          <input type="password" autoComplete="new-password" value={passwords.confirm}
            onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} />
        </label>
        <p className="admin-sub">Minimal 10 karakter, mengandung huruf dan angka.</p>
        <button type="submit" className="btn btn-ghost" disabled={busy === 'password'}>
          {busy === 'password' ? 'Memperbarui…' : 'Ganti Kata Sandi'}
        </button>
      </form>
      <hr className="admin-divider" />
      <div className="admin-user-actions">
        <button type="button" className="btn btn-ghost" onClick={onLogout}>
          ➜ Keluar dari Akun
        </button>
      </div>
    </>
  );
}
