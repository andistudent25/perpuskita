// ============================================================
// pages/AdminDashboard.jsx — dashboard admin lengkap & tersendiri.
// Tanpa header/footer publik. Semua data transaksi berasal dari
// database lewat services/db.js (pinjaman, pesanan, usulan,
// buku + moderasi, pengguna, kategori, override katalog,
// pengaturan, notifikasi, aktivitas). Katalog Open Library
// tetap dari services/api.js dengan override database.
// Tidak ada lagi localStorage untuk transaksi, tidak ada
// sukses palsu: pesan berhasil hanya sesudah database sukses.
// ============================================================
import { daysRemaining } from '../utils/daysRemaining.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import AppDialog from '../components/AppDialog.jsx';
import {
  CATALOG_CATEGORIES, categoryTableRows, countCatalog,
  fetchSharedCatalog, incompleteSubjects,
} from '../services/catalog.js';
import { effectivePrice, formatRupiah } from '../services/pricing.js';
import {
  fetchAllLoans, verifyFineDb, returnLoanDb, extendLoanDb, loanFineAmount,
  fetchAllOrders, updateOrderStatus,
  fetchAllProposals, updateProposalStatus, deleteProposal,
  fetchAllBooks, createBook, updateBook, moderateBook, deleteBook,
  uploadBookFile, signedFileUrl, withSignedCovers,
  fetchProfiles, updateProfileStatus, deleteProfile, isBlockedStatus,
  fetchCategories, saveCategory, deleteCategory,
  fetchOverrides, saveOverride as saveOverrideDb,
  fetchNotifications, markNotificationsRead, deleteAllNotifications,
  fetchSettings, saveSettings, cachedSettings, fetchActivity,
} from '../services/db.js';

const RAK = ['Koleksi Baru', 'Pemrograman', 'Sains', 'Sejarah', 'Fiksi', 'Bisnis', 'Seni', 'Sastra', 'Koleksi Umum'];

const Icon = ({ d, extra }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d={d} />{extra}
  </svg>
);
const ICONS = {
  proses: <Icon d="M21 12a9 9 0 1 1-3-6.7" extra={<path d="M21 3v6h-6" />} />,
  setujui: <Icon d="M4 12l5 5L20 6" />,
  tolak: <Icon d="M5 5l14 14M19 5L5 19" />,
  hapus: <Icon d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" />,
  edit: <Icon d="M17 3l4 4L8 20l-5 1 1-5z" />,
  harga: <Icon d="M12 7v10M15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.1 0 1.3-1.3 2.2-3 2.2-1.3 0-2.4-.5-3-1.5" extra={<circle cx="12" cy="12" r="9" />} />,
  diskon: <Icon d="M20 12l-8 8-9-9V4h7l10 8z" extra={<circle cx="7.5" cy="7.5" r="1.5" />} />,
  file: <Icon d="M6 2h8l5 5v15H6z" extra={<path d="M14 2v5h5" />} />,
  sampul: <Icon d="M21 16l-5-5-9 9" extra={<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /></>} />,
  posting: <Icon d="M12 19V5M5 12l7-7 7 7" />,
  draft: <Icon d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />,
  blokir: <Icon d="M5.6 5.6l12.8 12.8" extra={<circle cx="12" cy="12" r="9" />} />,
  aktifkan: <Icon d="M4 12l5 5L20 6" />,
};

const normText = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
const tanggal = (v) => (v ? new Date(v).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const tanggalJam = (v) => (v ? new Date(v).toLocaleString('id-ID') : '-');

export default function AdminDashboard({ onNavigate, onToast }) {
  const { user, logout, updateProfile, changePassword } = useAuth();
  const [section, setSection] = useState('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const menuToggle = useRef(null);
  const mainPanel = useRef(null);

  // Data database. null = belum dimuat (jangan tampilkan 0 palsu).
  const [users, setUsers] = useState(null);
  const [loans, setLoans] = useState(null);
  const [orders, setOrders] = useState(null);
  const [proposals, setProposals] = useState(null);
  const [books, setBooks] = useState(null);
  const [categories, setCategories] = useState(null);
  const [overrides, setOverrides] = useState({});
  const [notifications, setNotifications] = useState(null);
  const [activity, setActivity] = useState(null);
  const [settings, setSettings] = useState(cachedSettings);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');

  const [catalog, setCatalog] = useState(null); // null = belum dimuat
  const [catalogError, setCatalogError] = useState('');
  const [overrideCovers, setOverrideCovers] = useState({});
  const [catPage, setCatPage] = useState(0);
  const [modPage, setModPage] = useState(0);
  const [bookForm, setBookForm] = useState(null);
  const [actionModal, setActionModal] = useState(null);
  const [detailUsulan, setDetailUsulan] = useState(null);
  const [newCategory, setNewCategory] = useState('');
  const [profileName, setProfileName] = useState(user?.name || '');
  const [passwords, setPasswords] = useState({ old: '', next: '' });

  const navigateSection = (next) => {
    setSection(next);
    setQuery('');
    setCatPage(0);
    setModPage(0);
    if (window.matchMedia('(max-width: 820px)').matches) {
      setMenuOpen(false);
      requestAnimationFrame(() => {
        mainPanel.current?.focus({ preventScroll: true });
        mainPanel.current?.scrollIntoView({ block: 'start' });
      });
    }
  };

  useEffect(() => { setQuery(''); setCatPage(0); setModPage(0); }, [section]);

  // ---------- Muat data ----------
  const load = useCallback(async (only) => {
    const jobs = {
      users: async () => setUsers(await fetchProfiles()),
      loans: async () => setLoans(await fetchAllLoans()),
      orders: async () => setOrders(await fetchAllOrders()),
      proposals: async () => setProposals(await fetchAllProposals()),
      books: async () => setBooks(await withSignedCovers(await fetchAllBooks())),
      categories: async () => setCategories(await fetchCategories()),
      overrides: async () => setOverrides(await fetchOverrides()),
      notifications: async () => setNotifications(await fetchNotifications()),
      activity: async () => setActivity(await fetchActivity()),
      settings: async () => setSettings(await fetchSettings()),
    };
    const keys = only ? [only] : Object.keys(jobs);
    const settled = await Promise.allSettled(keys.map((k) => jobs[k]()));
    setErrors((prev) => {
      const next = { ...prev };
      settled.forEach((r, i) => {
        if (r.status === 'rejected') next[keys[i]] = r.reason?.message || 'Gagal memuat data dari database.';
        else delete next[keys[i]];
      });
      return next;
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let active = true;
    (async () => {
      // Katalog bersama dengan Statistik publik (services/catalog.js):
      // satu pengambilan ter-cache + coba ulang subjek gagal, jadi
      // total admin dan publik tidak beda lagi.
      try {
        const shared = await fetchSharedCatalog();
        if (!active) return;
        setCatalog(shared.catalogRows);
        const incomplete = shared.incomplete?.length
          ? shared.incomplete
          : incompleteSubjects(shared.results, shared.counts);
        if (shared.unavailable.length || incomplete.length) {
          const parts = [
            ...(shared.unavailable || []).map((c) => c.label),
            ...incomplete.map((c) => `${c.label} (${c.got} buku)`),
          ];
          setCatalogError(`Sebagian katalog Open Library belum lengkap: ${parts.join(', ')}. Total katalog sementara, hitungan sama dengan Statistik publik.`);
        }
      } catch {
        if (!active) return;
        setCatalog([]);
        setCatalogError('Katalog Open Library gagal dimuat. Periksa koneksi lalu muat ulang halaman.');
      }
    })();
    return () => { active = false; };
  }, []);

  // Sampul override katalog adalah path Storage privat: minta signed URL.
  useEffect(() => {
    const paths = Object.entries(overrides)
      .filter(([, ov]) => ov?.cover_url && !overrideCovers[ov.cover_url])
      .map(([, ov]) => ov.cover_url);
    if (!paths.length) return;
    let active = true;
    Promise.all(paths.map(async (p) => [p, await signedFileUrl(p)])).then((pairs) => {
      if (active) setOverrideCovers((prev) => ({ ...prev, ...Object.fromEntries(pairs) }));
    });
    return () => { active = false; };
  }, [overrides]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pintasan keyboard: 1-9 dan 0 untuk pindah menu admin.
  useEffect(() => {
    const keys = ['overview', 'loans', 'books', 'orders', 'proposals', 'users', 'categories', 'stats', 'settings', 'activity'];
    const onKey = (e) => {
      if (e.target.matches('input, textarea, select')) return;
      const idx = e.key === '0' ? 9 : Number(e.key) - 1;
      if (idx >= 0 && idx < keys.length) navigateSection(keys[idx]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Kunci sesi otomatis: admin keluar setelah 15 menit tidak aktif.
  useEffect(() => {
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        logout();
        onToast('Sesi admin dikunci otomatis (15 menit tidak aktif)');
        onNavigate('login');
      }, 15 * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Jalankan aksi database: toast sukses hanya sesudah berhasil,
  // lalu muat ulang data terkait supaya tampilan terkonfirmasi DB.
  async function act(key, fn, { reload, success } = {}) {
    if (busy) return;
    setBusy(key);
    try {
      const result = await fn();
      if (reload) await load(reload);
      if (success) onToast(typeof success === 'function' ? success(result) : success);
      return result === undefined ? true : result;
    } catch (error) {
      onToast(error.message || 'Aksi gagal disimpan ke database.');
      return undefined;
    } finally {
      setBusy('');
    }
  }

  // ---------- Turunan ----------
  const match = (text) => String(text || '').toLowerCase().includes(query.toLowerCase());
  const revenue = (orders || []).filter((o) => o.status === 'selesai')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const pendingOrders = (orders || []).filter((o) => o.status === 'menunggu').length;
  const pendingProposals = (proposals || []).filter((p) => p.status === 'menunggu').length;
  const pendingBooks = (books || []).filter((b) => b.status === 'menunggu').length;
  const activeLoans = (loans || []).filter((l) => !l.returned);
  const overdueLoans = activeLoans.filter(
    (l) => l.tanggalKembali && daysRemaining(l.tanggalKembali) < 0,
  );
  const unreadNotif = (notifications || []).filter((n) => n.status !== 'read').length;

  // Satu sumber hitung buku untuk Ringkasan, Statistik admin, dan
  // Statistik publik: buku database status posted didahulukan, lalu
  // katalog Open Library 6 subjek; dedupe judul+penulis pertama;
  // override hidden/deleted tidak terhitung. Total katalog = buku
  // posted terhitung + buku Open Library terhitung. Kategori hanya
  // dari field category — shelf/rak (mis. "Koleksi Baru") bukan
  // kategori dan tidak pernah masuk hitungan per kategori.
  const isPosted = (b) => normText(b.status) === 'posted';
  const postedCount = books ? books.filter(isPosted).length : null;
  const bookCounts = useMemo(() => countCatalog({
    posted: (books || []).filter(isPosted),
    catalogRows: catalog || [],
    overrides,
  }), [books, catalog, overrides]); // eslint-disable-line react-hooks/exhaustive-deps
  const categoryCounts = bookCounts.counts;
  const bookCountsReady = Boolean(books && catalog);

  const stats = [
    ['Pengguna terdaftar', users ? users.length : '…'],
    ['Pinjaman aktif', loans ? activeLoans.length : '…'],
    ['Pesanan menunggu', orders ? pendingOrders : '…'],
    ['Pendapatan (selesai)', orders ? formatRupiah(revenue) : '…'],
    ['Usulan menunggu', proposals ? pendingProposals : '…'],
    ['Buku menunggu moderasi', books ? pendingBooks : '…'],
    ['Buku terposting (database)', postedCount ?? '…'],
    ['Buku katalog Open Library terhitung', bookCountsReady ? bookCounts.catalogCounted : '…'],
    ['Total katalog', bookCountsReady ? bookCounts.total : '…'],
  ];
  // Baris tabel Kategori + bar Statistik dari hitungan bersama:
  // subjek katalog (urutan chip Produk) + Koleksi Umum + kategori
  // lain berbuku; kategori database 0 buku bukan subjek tidak
  // tampil sendiri (Sastra terlipat ke Fiksi di countCatalog).
  const categoryRows = categoryTableRows(
    bookCounts,
    CATALOG_CATEGORIES.map((c) => c.label),
    categories || [],
  );
  const categoryBars = categoryRows
    .filter((row) => row.value > 0)
    .map((row) => [row.label, row.value]);
  const maxCategory = Math.max(1, ...categoryBars.map(([, n]) => n));

  const shownLoans = (loans || []).filter((l) => match(
    `${(l.books || []).map((b) => b.title).join(' ')} ${l.nama} ${l.nim}`,
  ));
  const shownOrders = (orders || []).filter((o) => match(`${o.buyerName} ${o.email} ${o.status} ${o.id}`));
  const shownProposals = (proposals || []).filter((p) => match(`${p.title} ${p.author} ${p.proposer} ${p.status}`));
  const shownUsers = (users || []).filter((u) => match(`${u.name} ${u.email} ${u.role}`));
  const shownDbBooks = (books || []).filter((b) => match(`${b.title} ${b.author} ${b.status} ${b.category} ${b.shelf}`));
  const shownCatalog = (catalog || []).filter((b) => match(
    `${overrides[b.id]?.title_override || b.title} ${(b.authors || []).join(' ')} ${b.category || ''}`,
  ));
  const categoryNames = (categories || []).map((c) => c.name);

  function exportCsv(filename, rows) {
    const safeCell = (cell) => {
      let value = String(cell ?? '');
      if (/^[\s\u0000-\u001f]*[=+@-]/.test(value)) value = `'${value}`;
      return `"${value.replaceAll('"', '""')}"`;
    };
    const csv = '﻿' + rows.map((row) => row.map(safeCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Data diunduh: ${filename}`);
  }

  const errorBox = (key, label) => errors[key] && (
    <p className="admin-sub" role="alert">
      {label} gagal dimuat dari database. {errors[key]}{' '}
      <button type="button" className="btn btn-ghost" onClick={() => load(key)}>Coba lagi</button>
    </p>
  );
  const loadingBox = (data, label) => data === null && !Object.keys(errors).length && (
    <p className="admin-sub" role="status">Memuat {label} dari database…</p>
  );

  // ---------- Aksi per modul ----------
  const loanStatus = (l) => (l.returned ? 'Kembali'
    : l.tanggalKembali && daysRemaining(l.tanggalKembali) < 0 ? 'Terlambat' : 'Aktif');

  async function saveOverride(bookId, patch, successMsg) {
    const saved = await act(`ov-${bookId}`, () => saveOverrideDb(bookId, patch));
    if (!saved) return;
    setOverrides((prev) => ({ ...prev, [bookId]: { ...(prev[bookId] || {}), ...patch, ...saved } }));
    onToast(successMsg || 'Kontrol buku disimpan ke database');
  }

  async function uploadCatalogFile(book, file, kind) {
    const path = await act(`up-${book.id}`, () => uploadBookFile(file, kind === 'cover' ? 'cover' : 'pdf'));
    if (!path) return;
    await saveOverride(book.id, kind === 'cover' ? { cover_url: path } : { pdf_url: path },
      kind === 'cover' ? 'Sampul tersimpan di Storage' : 'File buku tersimpan di Storage');
  }

  async function submitBook(e) {
    e.preventDefault();
    const form = bookForm;
    const done = await act('book-form', async () => {
      let coverPath = form.coverPath || null;
      let pdfPath = form.pdfPath || null;
      if (form.coverFile) coverPath = await uploadBookFile(form.coverFile, 'cover');
      if (form.pdfFile) pdfPath = await uploadBookFile(form.pdfFile, 'pdf');
      const price = form.free ? 0 : Math.max(0, Number(form.price) || 0);
      if (form.dbId) {
        return updateBook(form.dbId, {
          title: form.title.trim(), author: form.author.trim(),
          category: form.category, shelf: form.shelf || 'Koleksi Umum', price,
          cover_url: coverPath, pdf_url: pdfPath,
        });
      }
      return createBook({
        title: form.title, author: form.author, category: form.category,
        shelf: form.shelf || 'Koleksi Baru', price, status: 'posted', coverPath, pdfPath,
      });
    }, { reload: 'books' });
    if (done) {
      onToast(form.dbId ? `Buku “${form.title}” diperbarui di database` : `Buku “${form.title}” ditambahkan dan terposting`);
      setBookForm(null);
    }
  }

  async function importCsv(file) {
    const text = await file.text();
    const rows = text.split('\n').map((r) => r.trim()).filter(Boolean)
      .map((r) => r.split(',').map((x) => (x || '').trim()))
      .filter(([title]) => title && title.toLowerCase() !== 'judul');
    if (!rows.length) { onToast('Tidak ada baris buku yang bisa diimpor dari CSV itu.'); return; }
    let ok = 0;
    await act('import-csv', async () => {
      for (const [title, author, category, price] of rows) {
        // Satu per satu supaya kegagalan satu baris tidak menelan sisanya.
        try {
          await createBook({
            title, author: author || '', category: category || 'Koleksi Umum',
            shelf: 'Koleksi Baru', price: Number(price) || 0, status: 'posted',
          });
          ok += 1;
        } catch (error) { console.error('[admin] impor CSV gagal:', title, error); }
      }
    }, { reload: 'books' });
    onToast(ok === rows.length
      ? `${ok} buku terimpor ke database`
      : `${ok} dari ${rows.length} buku terimpor; sisanya gagal, periksa konsol.`);
  }

  function exportDbJson() {
    const data = {
      dieksporPada: new Date().toISOString(),
      pengaturan: settings, pengguna: users, pinjaman: loans, pesanan: orders,
      usulan: proposals, buku: books, kategori: categories,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ekspor-perpuskita-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Ekspor data database diunduh (hanya baca)');
  }

  function onPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await updateProfile({ photo: reader.result });
        onToast('Foto profil admin diperbarui');
      } catch (error) { onToast(error.message); }
    };
    reader.readAsDataURL(file);
  }

  const actionIsNumber = ['price', 'modprice', 'discount'].includes(actionModal?.type);
  const actionValueValid = !actionModal
    || (String(actionModal.value).trim() !== '' && (actionIsNumber
      ? Number.isFinite(Number(actionModal.value)) && Number(actionModal.value) >= 0
        && (actionModal.type !== 'discount' || Number(actionModal.value) <= 90)
      : true));

  async function submitActionModal() {
    const { type, book, value, shelf } = actionModal;
    if (type === 'modprice') {
      const final = Math.max(0, Number(value) || 0);
      const done = await act(`mod-${book.dbId}`,
        () => moderateBook(book, 'posted', { price: final, shelf: shelf || book.shelf || 'Koleksi Baru' }),
        { reload: 'books' });
      if (done) onToast(`“${book.title}” disetujui, harga final ${formatRupiah(final)}, terposting ke publik`);
    } else if (type === 'price') {
      await saveOverride(book.id, { price: Math.max(0, Number(value) || 0) }, 'Harga katalog disimpan ke database');
    } else if (type === 'discount') {
      await saveOverride(book.id, { discount: Math.min(90, Math.max(0, Number(value) || 0)) }, 'Diskon disimpan ke database');
    } else if (type === 'title') {
      await saveOverride(book.id, { title_override: value.trim() }, 'Judul katalog disimpan ke database');
    }
    setActionModal(null);
  }

  const MENU = [
    ['overview', 'Ringkasan'],
    ['loans', 'Daftar Pinjam Buku'],
    ['books', 'Kelola Buku'],
    ['orders', 'Pesanan & Pendapatan'],
    ['proposals', `Usulan Buku${pendingProposals ? ` (${pendingProposals})` : ''}`],
    ['users', 'Pengguna'],
    ['categories', 'Kategori Buku'],
    ['stats', 'Statistik'],
    ['settings', 'Pengaturan'],
    ['activity', 'Catatan Aktivitas'],
    ['profile', 'Profil Admin'],
  ];

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar" onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          menuToggle.current?.focus();
        }
      }}>
        <div className="admin-brand"><img loading="lazy" src="/logo-perpuskita.svg" alt="Logo PerpusKita" width="30" height="30" /> <span>Perpus<em>Kita</em></span></div>
        <div className="admin-profile-chip">
          {user.photo ? (
            <img loading="lazy" src={user.photo} alt="Foto profil admin" />
          ) : (
            <span className="admin-avatar-fallback">{(user.name || 'A').slice(0, 1).toUpperCase()}</span>
          )}
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
            <small className="admin-role">ADMIN</small>
          </div>
        </div>
        <button type="button" className="admin-notif-btn" onClick={() => navigateSection('notifications')}>
          Notifikasi{unreadNotif ? ` (${unreadNotif})` : ''}
        </button>
        <button ref={menuToggle} type="button" className="admin-menu-toggle btn btn-ghost"
          aria-expanded={menuOpen} aria-controls="admin-navigation"
          onClick={() => setMenuOpen((open) => !open)}>Menu Admin</button>
        <div id="admin-navigation" className={`admin-navigation ${menuOpen ? 'is-open' : ''}`}>
          <nav className="admin-menu" aria-label="Menu admin">
            {MENU.map(([key, label]) => (
              <button key={key} type="button"
                className={section === key ? 'admin-menu-active' : ''}
                aria-current={section === key ? 'page' : undefined}
                onClick={() => navigateSection(key)}>
                {label}
              </button>
            ))}
          </nav>
          <div className="admin-sidebar-foot">
            <button type="button" onClick={() => onNavigate('home')}>Jelajahi Beranda</button>
            <button type="button" onClick={() => {
              logout();
              onToast('Admin sudah keluar. Sampai jumpa');
              onNavigate('home');
            }}>Keluar</button>
          </div>
        </div>
      </aside>

      <main className="admin-main" ref={mainPanel} tabIndex={-1}>
        {section === 'notifications' && <h1>Notifikasi</h1>}
        {section !== 'overview' && section !== 'profile' && section !== 'settings' && (
          <input key={section} className="admin-search" placeholder="Cari di daftar ini…"
            aria-label="Cari di daftar ini" value={query}
            onChange={(e) => { setQuery(e.target.value); setCatPage(0); setModPage(0); }} />
        )}

        {section === 'notifications' && (
          <section>
            {errorBox('notifications', 'Notifikasi')}
            {loadingBox(notifications, 'notifikasi')}
            <div className="admin-user-actions" style={{ margin: '0 0 1rem' }}>
              <button type="button" className="btn btn-ghost" disabled={!!busy || !unreadNotif}
                onClick={() => act('notif-read',
                  () => markNotificationsRead((notifications || []).filter((n) => n.status !== 'read').map((n) => n.id)),
                  { reload: 'notifications', success: 'Semua notifikasi ditandai dibaca' })}>
                Tandai Semua Dibaca
              </button>
              <button type="button" className="btn btn-ghost" disabled={!!busy || !(notifications || []).length}
                onClick={() => {
                  if (!window.confirm('Hapus semua notifikasi?')) return;
                  act('notif-del', deleteAllNotifications,
                    { reload: 'notifications', success: 'Semua notifikasi dihapus dari database' });
                }}>
                Hapus Semua Pesan
              </button>
            </div>
            <table className="admin-table notifications-table" style={{ tableLayout: 'fixed', width: '100%' }}>
              <thead><tr><th>Pesan</th><th>Tanggal</th><th>Status</th><th>Waktu</th></tr></thead>
              <tbody>
                {(notifications || []).filter((n) => match(n.message || n.title || '')).length === 0
                  ? <tr><td>{notifications === null ? 'Memuat…' : 'Tidak ada notifikasi.'}</td><td>-</td><td>-</td><td>-</td></tr>
                  : (notifications || []).filter((n) => match(n.message || n.title || '')).map((n) => (
                    <tr key={n.id}>
                      <td style={{ textAlign: 'left', verticalAlign: 'middle' }}>{n.message || n.title || n.body || '-'}</td>
                      <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>{tanggal(n.created_at)}</td>
                      <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>{n.status === 'read' ? 'Dibaca' : 'Baru'}</td>
                      <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>{n.created_at ? new Date(n.created_at).toLocaleTimeString('id-ID') : '-'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
        )}

        {section === 'overview' && (
          <>
            <h1>Ringkasan Perpustakaan</h1>
            {errorBox('users', 'Data pengguna')}{errorBox('loans', 'Data pinjaman')}
            {errorBox('orders', 'Data pesanan')}{errorBox('proposals', 'Data usulan')}
            {errorBox('books', 'Data buku')}
            <section className="admin-stats">
              {stats.map(([label, value]) => (
                <article key={label} className="admin-stat-card">
                  <strong>{value}</strong>
                  <span>{label}</span>
                </article>
              ))}
            </section>
            {catalog === null && (
              <p className="admin-sub" role="status">Katalog Open Library masih dimuat; total katalog belum ditampilkan.</p>
            )}
            {catalogError && <p className="admin-sub" role="alert">{catalogError}</p>}
            {overdueLoans.length > 0 && (
              <>
                <h2 className="admin-overdue-title">Lewat Tenggat ({overdueLoans.length})</h2>
                <ul className="admin-list admin-overdue-list">
                  {overdueLoans.map((l) => (
                    <li key={l.id}>
                      <span>{(l.books || []).map((b) => b.title).join(', ') || '-'}</span>
                      <small>
                        {l.nama || '-'} · tenggat {tanggal(l.tanggalKembali)}
                        {loanFineAmount(l, settings.finePerDay) > 0
                          ? ` · denda ${formatRupiah(loanFineAmount(l, settings.finePerDay))}` : ''}
                      </small>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h2>Pinjaman Terbaru</h2>
            {loans === null ? <p className="admin-sub" role="status">Memuat pinjaman dari database…</p>
              : loans.length === 0 ? <p className="admin-sub">Belum ada pinjaman.</p> : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table recent-loans-table" style={{ width: '100%', tableLayout: 'fixed' }}>
                    <colgroup><col style={{ width: '48px' }} /><col style={{ width: '40%' }} /><col style={{ width: '20%' }} /><col style={{ width: '20%' }} /><col /></colgroup>
                    <thead><tr><th>No</th><th>Judul Buku</th><th>Peminjam</th><th>Tanggal Kembali</th><th>Status</th></tr></thead>
                    <tbody>
                      {loans.slice(0, 5).map((l, i) => (
                        <tr key={l.id}>
                          <td style={{ textAlign: 'center' }}>{i + 1}</td>
                          <td>{(l.books || []).map((b) => b.title).join(', ') || '-'}</td>
                          <td style={{ textAlign: 'center' }}>{l.nama || '-'}</td>
                          <td>{tanggal(l.tanggalKembali)}</td>
                          <td>{loanStatus(l)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </>
        )}

        {section === 'loans' && (
          <>
            <h1>Daftar Pinjam Buku</h1>
            {errorBox('loans', 'Daftar pinjam')}
            <button type="button" className="btn btn-ghost admin-add-btn" disabled={!loans}
              onClick={() => exportCsv('daftar-pinjaman.csv', [
                ['Judul', 'Peminjam', 'NIM', 'Status', 'Tenggat', 'Denda'],
                ...(loans || []).map((l) => [
                  (l.books || []).map((b) => b.title).join('; '), l.nama, l.nim,
                  loanStatus(l), l.tanggalKembali || '', loanFineAmount(l, settings.finePerDay),
                ]),
              ])}>Ekspor CSV</button>
            <button type="button" className="btn btn-ghost admin-add-btn" onClick={() => window.print()}>
              Cetak Laporan
            </button>
            {loans === null ? <p className="admin-sub" role="status">Memuat daftar pinjam dari database…</p>
              : shownLoans.length === 0 ? <p className="admin-sub">Belum ada pinjaman yang cocok.</p> : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table admin-loans-table" style={{ width: '100%', tableLayout: 'fixed' }}>
                    <colgroup><col style={{ width: '48px' }} /><col style={{ width: '32%' }} /><col style={{ width: '18%' }} /><col style={{ width: '14%' }} /><col style={{ width: '12%' }} /><col /></colgroup>
                    <thead><tr><th>No</th><th>Judul Buku</th><th>Peminjam</th><th>Tenggat</th><th>Status</th><th>Aksi</th></tr></thead>
                    <tbody>
                      {shownLoans.map((l, i) => {
                        const fine = loanFineAmount(l, settings.finePerDay);
                        return (
                          <tr key={l.id}>
                            <td style={{ textAlign: 'center' }}>{i + 1}</td>
                            <td style={{ textAlign: 'center' }}>
                              {(l.books || []).map((b) => b.title).join(', ') || '-'}
                              {fine > 0 ? ` · denda ${formatRupiah(fine)}` : ''}
                              {l.fineStatus === 'menunggu_verifikasi' ? ' · denda menunggu verifikasi' : ''}
                              {l.dendaDibayar ? ' · denda lunas' : ''}
                            </td>
                            <td style={{ textAlign: 'center' }}>{l.nama || '-'}{l.nim ? ` (${l.nim})` : ''}</td>
                            <td style={{ textAlign: 'center' }}>{tanggal(l.tanggalKembali)}</td>
                            <td style={{ textAlign: 'center' }}>{loanStatus(l)}</td>
                            <td>
                              <span className="admin-user-actions" style={{ justifyContent: 'center' }}>
                                {l.fineStatus === 'menunggu_verifikasi' && (
                                  <button type="button" className="btn btn-primary" disabled={!!busy}
                                    onClick={() => act(`fine-${l.id}`, () => verifyFineDb(l),
                                      { reload: 'loans', success: 'Pembayaran denda terverifikasi di database' })}>
                                    Verifikasi Denda
                                  </button>
                                )}
                                {!l.returned && (
                                  <>
                                    <button type="button" className="btn btn-ghost" disabled={!!busy}
                                      onClick={() => act(`ext-${l.id}`, () => extendLoanDb(l, settings.loanDays),
                                        { reload: 'loans', success: `Pinjaman diperpanjang ${settings.loanDays} hari` })}>
                                      Perpanjang
                                    </button>
                                    <button type="button" className="btn btn-primary" disabled={!!busy}
                                      onClick={() => {
                                        if (!window.confirm('Tandai pinjaman ini sudah kembali?')) return;
                                        act(`ret-${l.id}`, () => returnLoanDb(l.id),
                                          { reload: 'loans', success: 'Buku ditandai sudah kembali di database' });
                                      }}>
                                      Sudah Kembali
                                    </button>
                                  </>
                                )}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
          </>
        )}

        {section === 'books' && (
          <>
            <h1>Kelola Buku</h1>
            {errorBox('books', 'Data buku')}{errorBox('overrides', 'Penyesuaian katalog')}
            {errorBox('categories', 'Kategori')}
            <button type="button" className="btn btn-primary admin-add-btn"
              onClick={() => setBookForm({
                title: '', author: '', category: categoryNames[0] || 'Koleksi Umum',
                shelf: 'Koleksi Baru',
                free: true, price: 50000, coverFile: null, pdfFile: null,
              })}>
              + Tambah Buku Baru
            </button>

            <h2>Upload &amp; Moderasi Buku</h2>
            {books === null ? <p className="admin-sub" role="status">Memuat buku database…</p>
              : shownDbBooks.length === 0 ? <p className="admin-sub">Belum ada buku database yang cocok.</p> : (
                <>
                  <div className="admin-user-actions" style={{ marginBottom: '0.6rem' }}>
                    <button type="button" className="btn btn-ghost" disabled={modPage === 0}
                      onClick={() => setModPage(modPage - 1)}>← Sebelumnya</button>
                    <span>Halaman {modPage + 1} dari {Math.max(1, Math.ceil(shownDbBooks.length / 10))}</span>
                    <button type="button" className="btn btn-ghost"
                      disabled={(modPage + 1) * 10 >= shownDbBooks.length}
                      onClick={() => setModPage(modPage + 1)}>Berikutnya →</button>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table className="admin-table moderation-table">
                      <thead><tr><th>No</th><th>Judul Buku</th><th>Penulis</th><th>Rak</th><th>Sampul</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead>
                      <tbody>
                        {shownDbBooks.slice(modPage * 10, modPage * 10 + 10).map((b, idx) => (
                          <tr key={b.id}>
                            <td style={{ textAlign: 'center' }}>{modPage * 10 + idx + 1}</td>
                            <td>{b.title}</td>
                            <td>{b.author || (b.authors || []).join(', ') || '-'}</td>
                            <td>{b.shelf || 'Koleksi Baru'}</td>
                            <td style={{ textAlign: 'center' }}>
                              {b.coverUrl
                                ? <img loading="lazy" width="36" style={{ display: 'block', margin: '0 auto', borderRadius: '4px' }} src={b.coverUrl} alt="" />
                                : '-'}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {b.status === 'menunggu' || b.status === 'proses'
                                ? `diajukan ${formatRupiah(b.proposedPrice ?? b.price ?? 0)}`
                                : effectivePrice(b) === 0 ? 'Gratis' : formatRupiah(effectivePrice(b))}
                            </td>
                            <td style={{ textAlign: 'center' }}>{(b.status || 'menunggu').toUpperCase()}</td>
                            <td>
                              <span className="admin-user-actions">
                                {(b.status === 'menunggu' || b.status === 'proses') && (
                                  <>
                                    <button type="button" className="btn btn-ghost" title="Proses" aria-label="Proses"
                                      disabled={!!busy || b.status === 'proses'}
                                      onClick={() => act(`mod-${b.dbId}`, () => moderateBook(b, 'proses'),
                                        { reload: 'books', success: `“${b.title}” ditandai sedang diproses` })}>
                                      {ICONS.proses}
                                    </button>
                                    <button type="button" className="btn btn-primary" title="Setujui (harga final + rak)"
                                      aria-label="Setujui" disabled={!!busy}
                                      onClick={() => setActionModal({
                                        type: 'modprice', book: b,
                                        value: String(b.proposedPrice ?? b.price ?? 0),
                                        shelf: b.shelf || 'Koleksi Baru',
                                      })}>
                                      {ICONS.setujui}
                                    </button>
                                    <button type="button" className="btn btn-ghost" title="Tolak" aria-label="Tolak"
                                      disabled={!!busy}
                                      onClick={() => act(`mod-${b.dbId}`, () => moderateBook(b, 'ditolak'),
                                        { reload: 'books', success: `“${b.title}” ditolak` })}>
                                      {ICONS.tolak}
                                    </button>
                                  </>
                                )}
                                <button type="button" className="btn btn-ghost" title="Edit Buku" aria-label="Edit Buku"
                                  disabled={!!busy}
                                  onClick={() => setBookForm({
                                    dbId: b.dbId, title: b.title, author: b.author || '',
                                    category: b.category || 'Koleksi Umum',
                                    shelf: b.shelf || 'Koleksi Umum',
                                    free: effectivePrice(b) === 0, price: b.price || 0,
                                    coverPath: b.coverPath, pdfPath: b.pdfPath,
                                    coverFile: null, pdfFile: null,
                                  })}>
                                  {ICONS.edit}
                                </button>
                                <button type="button" className="btn btn-ghost" title="Hapus" aria-label="Hapus"
                                  disabled={!!busy}
                                  onClick={() => {
                                    if (!window.confirm(`Hapus buku “${b.title}” dari database?`)) return;
                                    act(`del-${b.dbId}`, () => deleteBook(b.dbId),
                                      { reload: 'books', success: `Buku “${b.title}” dihapus dari database` });
                                  }}>
                                  {ICONS.hapus}
                                </button>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

            <h2>Produk (Katalog Open Library)</h2>
            {catalogError && <p className="admin-sub" role="alert">{catalogError}</p>}
            {catalog === null ? <p className="admin-sub" role="status">Memuat katalog Open Library…</p> : (
              <>
                <div className="admin-user-actions" style={{ marginBottom: '0.6rem' }}>
                  <button type="button" className="btn btn-ghost" disabled={catPage === 0}
                    onClick={() => setCatPage(catPage - 1)}>← Sebelumnya</button>
                  <span>Halaman {catPage + 1} dari {Math.max(1, Math.ceil(shownCatalog.length / 10))}</span>
                  <button type="button" className="btn btn-ghost"
                    disabled={(catPage + 1) * 10 >= shownCatalog.length}
                    onClick={() => setCatPage(catPage + 1)}>Berikutnya →</button>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead><tr><th>No</th><th>Judul Buku</th><th>Penulis</th><th>Rak</th><th>Sampul</th><th>Aksi</th></tr></thead>
                    <tbody>
                      {shownCatalog.slice(catPage * 10, catPage * 10 + 10).map((b, i) => {
                        const ov = overrides[b.id] || {};
                        const cover = (ov.cover_url && overrideCovers[ov.cover_url])
                          || (b.coverId ? `https://covers.openlibrary.org/b/id/${b.coverId}-S.jpg` : null);
                        return (
                          <tr key={`${b.id}-${b.category}`}>
                            <td>{catPage * 10 + i + 1}</td>
                            <td>
                              {ov.title_override || b.title}
                              <small> · {ov.hidden ? 'TERSEMBUNYI' : 'TERPOSTING'}
                                {` · ${effectivePrice(b, ov) === 0 ? 'Gratis' : formatRupiah(effectivePrice(b, ov))}`}
                                {ov.discount ? ` · -${ov.discount}%` : ''}
                                {ov.pdf_url ? ' · ada file' : ''}</small>
                            </td>
                            <td>{(b.authors || []).join(', ') || '-'}</td>
                            <td>
                              {/* catalog_overrides tidak punya kolom rak:
                                  rak katalog Open Library mengikuti kategori. */}
                              {b.category || 'Koleksi Umum'}
                            </td>
                            <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                              {cover
                                ? <img style={{ display: 'block', margin: '0 auto', borderRadius: '4px' }} loading="lazy" width="36" src={cover} alt="" />
                                : '-'}
                            </td>
                            <td>
                              <span className="admin-user-actions">
                                <button type="button" className="btn btn-ghost" title="Atur Harga" aria-label="Atur Harga"
                                  onClick={() => setActionModal({ type: 'price', book: b, value: String(ov.price ?? effectivePrice(b, ov)) })}>
                                  {ICONS.harga}
                                </button>
                                <button type="button" className="btn btn-ghost" title="Pasang Diskon" aria-label="Pasang Diskon"
                                  onClick={() => setActionModal({ type: 'discount', book: b, value: String(ov.discount || 0) })}>
                                  {ICONS.diskon}
                                </button>
                                <label className="btn btn-ghost" title="Upload File Buku (PDF/lainnya)">
                                  {ICONS.file}
                                  <input type="file" hidden accept=".pdf,.epub,.mobi,.txt"
                                    onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCatalogFile(b, f, 'file'); e.target.value = ''; }} />
                                </label>
                                <label className="btn btn-ghost" title="Upload Sampul">
                                  {ICONS.sampul}
                                  <input type="file" hidden accept="image/*"
                                    onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCatalogFile(b, f, 'cover'); e.target.value = ''; }} />
                                </label>
                                {ov.hidden
                                  ? (
                                    <button type="button" className="btn btn-primary" title="Tampilkan" aria-label="Tampilkan"
                                      disabled={!!busy}
                                      onClick={() => saveOverride(b.id, { hidden: false }, 'Buku katalog ditampilkan lagi')}>
                                      {ICONS.posting}
                                    </button>
                                  ) : (
                                    <button type="button" className="btn btn-ghost" title="Sembunyikan" aria-label="Sembunyikan"
                                      disabled={!!busy}
                                      onClick={() => saveOverride(b.id, { hidden: true }, 'Buku katalog disembunyikan dari Produk')}>
                                      {ICONS.draft}
                                    </button>
                                  )}
                                <button type="button" className="btn btn-ghost" title="Edit Judul" aria-label="Edit Judul"
                                  onClick={() => setActionModal({ type: 'title', book: b, value: ov.title_override || b.title })}>
                                  {ICONS.edit}
                                </button>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {bookForm && (
              <AppDialog label={bookForm.dbId ? 'Edit Buku' : 'Tambah Buku Baru'} onClose={() => setBookForm(null)}>
                <form className="admin-form modal-card" onSubmit={submitBook}>
                  <h2>{bookForm.dbId ? 'Edit Buku' : 'Tambah Buku Baru'}</h2>
                  <label>Judul buku
                    <input required value={bookForm.title}
                      onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} />
                  </label>
                  <label>Penulis
                    <input required value={bookForm.author}
                      onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} />
                  </label>
                  <label>Kategori
                    <select value={bookForm.category}
                      onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })}>
                      {[...new Set([...categoryNames, bookForm.category])].filter(Boolean)
                        .map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label>Rak
                    <select value={bookForm.shelf || 'Koleksi Umum'}
                      onChange={(e) => setBookForm({ ...bookForm, shelf: e.target.value })}>
                      {[...new Set([...RAK, bookForm.shelf])].filter(Boolean)
                        .map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </label>
                  <label>Jenis
                    <select value={bookForm.free ? 'gratis' : 'berbayar'}
                      onChange={(e) => setBookForm({ ...bookForm, free: e.target.value === 'gratis' })}>
                      <option value="gratis">Gratis dibaca</option>
                      <option value="berbayar">E-book berbayar</option>
                    </select>
                  </label>
                  {!bookForm.free && (
                    <label>Harga (Rp)
                      <input type="number" min="0" step="1000" value={bookForm.price}
                        onChange={(e) => setBookForm({ ...bookForm, price: e.target.value })} />
                    </label>
                  )}
                  <label>Sampul (opsional, diunggah ke Storage)
                    <input type="file" accept="image/*"
                      onChange={(e) => setBookForm({ ...bookForm, coverFile: e.target.files?.[0] || null })} />
                  </label>
                  <label>File buku PDF (opsional, diunggah ke Storage)
                    <input type="file" accept=".pdf,.epub,.mobi,.txt"
                      onChange={(e) => setBookForm({ ...bookForm, pdfFile: e.target.files?.[0] || null })} />
                  </label>
                  <div className="admin-user-actions">
                    <button type="submit" className="btn btn-primary" disabled={busy === 'book-form'}>
                      {busy === 'book-form' ? 'Menyimpan…' : bookForm.dbId ? 'Simpan Perubahan' : 'Posting ke Publik'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setBookForm(null)}>Batal</button>
                  </div>
                </form>
              </AppDialog>
            )}
          </>
        )}

        {section === 'orders' && (
          <>
            <h1>Pesanan &amp; Pendapatan</h1>
            {errorBox('orders', 'Pesanan')}
            <p className="admin-sub">
              Total pendapatan (pesanan selesai): <strong>{orders ? formatRupiah(revenue) : '…'}</strong>
              {orders ? ` dari ${orders.length} pesanan (${pendingOrders} menunggu verifikasi).` : ''}
            </p>
            <button type="button" className="btn btn-ghost admin-add-btn" disabled={!orders}
              onClick={() => exportCsv('pesanan.csv', [
                ['Nomor', 'Pembeli', 'Email', 'Buku', 'Total', 'Status', 'Waktu'],
                ...(orders || []).map((o) => [o.id, o.buyerName, o.email,
                  (o.books || []).map((b) => b.title).join('; '), o.total, o.status, o.createdAt]),
              ])}>Ekspor CSV</button>
            {orders === null ? <p className="admin-sub" role="status">Memuat pesanan dari database…</p>
              : shownOrders.length === 0 ? <p className="admin-sub">Belum ada pesanan yang cocok.</p> : (
                <ul className="admin-list">
                  {shownOrders.map((o) => (
                    <li key={o.id}>
                      <span>
                        #{o.id} · {o.buyerName || o.email} <small>· {o.email}</small>
                        <small> · {(o.books || []).map((b) => b.title).join(', ')}</small>
                        <small> · {tanggalJam(o.createdAt)}</small>
                      </span>
                      <span className="admin-user-actions">
                        <strong>{formatRupiah(o.total)}</strong>
                        <select value={o.status} disabled={!!busy} aria-label={`Status pesanan ${o.id}`}
                          onChange={(e) => act(`ord-${o.id}`, () => updateOrderStatus(o, e.target.value),
                            { reload: 'orders', success: `Pesanan #${o.id} sekarang ${e.target.value} di database` })}>
                          <option value="menunggu">Menunggu</option>
                          <option value="selesai">Selesai (terverifikasi)</option>
                          <option value="ditolak">Ditolak</option>
                          <option value="dibatalkan">Dibatalkan</option>
                        </select>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
          </>
        )}

        {section === 'proposals' && (
          <>
            <h1>Persetujuan Usulan Buku</h1>
            {errorBox('proposals', 'Usulan')}
            {proposals === null ? <p className="admin-sub" role="status">Memuat usulan dari database…</p>
              : shownProposals.length === 0 ? <p className="admin-sub">Belum ada usulan yang cocok.</p> : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead><tr><th>No</th><th>Judul</th><th>Penulis</th><th>Pengusul</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead>
                    <tbody>
                      {shownProposals.map((p, i) => (
                        <tr key={p.id}>
                          <td>{i + 1}</td><td>{p.title}</td><td>{p.author || '-'}</td>
                          <td>{p.proposer || '-'}</td><td>{p.reason || '-'}</td>
                          <td>{(p.status || 'menunggu').toUpperCase()}</td>
                          <td>
                            <span className="admin-user-actions">
                              <button type="button" className="btn btn-ghost" onClick={() => setDetailUsulan(p)}>Detail</button>
                              <button type="button" className="btn btn-ghost" title="Proses" aria-label="Proses"
                                disabled={!!busy || p.status === 'proses'}
                                onClick={() => act(`prop-${p.id}`, () => updateProposalStatus(p, 'proses'),
                                  { reload: 'proposals', success: 'Usulan ditandai diproses di database' })}>
                                {ICONS.proses}
                              </button>
                              {['menunggu', 'proses'].includes(p.status || 'menunggu') && (
                                <>
                                  <button type="button" className="btn btn-primary" title="Setujui" aria-label="Setujui"
                                    disabled={!!busy}
                                    onClick={() => act(`prop-${p.id}`, () => updateProposalStatus(p, 'disetujui'),
                                      { reload: 'proposals', success: 'Usulan disetujui di database' })}>
                                    {ICONS.setujui}
                                  </button>
                                  <button type="button" className="btn btn-ghost" title="Tolak" aria-label="Tolak"
                                    disabled={!!busy}
                                    onClick={() => act(`prop-${p.id}`, () => updateProposalStatus(p, 'ditolak'),
                                      { reload: 'proposals', success: 'Usulan ditolak di database' })}>
                                    {ICONS.tolak}
                                  </button>
                                </>
                              )}
                              <button type="button" className="btn btn-ghost" title="Hapus" aria-label="Hapus"
                                disabled={!!busy}
                                onClick={() => {
                                  if (!window.confirm(`Hapus usulan “${p.title}”?`)) return;
                                  act(`prop-${p.id}`, () => deleteProposal(p.id),
                                    { reload: 'proposals', success: 'Usulan dihapus dari database' });
                                }}>
                                {ICONS.hapus}
                              </button>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </>
        )}

        {section === 'users' && (
          <>
            <h1>Pengguna</h1>
            {errorBox('users', 'Daftar pengguna')}
            <p role="status" className="admin-muted">
              {users === null && !errors.users && 'Memuat daftar pengguna dari database…'}
              {users !== null && `${shownUsers.length} dari ${users.length} profil ditampilkan.`}
            </p>
            {users !== null && shownUsers.length === 0 && (
              <p>{query ? 'Tidak ada profil yang cocok dengan pencarian.' : 'Belum ada profil yang tersedia.'}</p>
            )}
            {users !== null && shownUsers.length > 0 && (
              <>
                <button type="button" className="btn btn-ghost admin-add-btn"
                  onClick={() => exportCsv('pengguna.csv', [
                    ['Nama', 'Email', 'Peran', 'Status'],
                    ...users.map((u) => [u.name, u.email, u.role, isBlockedStatus(u.status) ? 'diblokir' : 'aktif']),
                  ])}>Ekspor CSV</button>
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table users-table">
                    <thead><tr><th style={{ width: '130px' }}>No. Anggota</th><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
                    <tbody>
                      {shownUsers.map((u) => {
                        const blocked = isBlockedStatus(u.status);
                        const isAdmin = u.role === 'admin';
                        return (
                          <tr key={u.id}>
                            <td style={{ width: '130px' }}>{'PK-' + Math.abs([...String(u.email || u.id || '')].reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)).toString().padStart(8, '0').slice(0, 8)}</td>
                            <td>{u.name || '-'}</td>
                            <td>{u.email || '-'}</td>
                            <td>{isAdmin ? 'ADMIN' : 'USER'}</td>
                            <td>{blocked ? 'DIBLOKIR' : 'AKTIF'}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {!isAdmin && (
                                <span className="admin-user-actions">
                                  {blocked ? (
                                    <button type="button" className="btn btn-ghost" title="Aktifkan" aria-label="Aktifkan"
                                      disabled={!!busy}
                                      onClick={async () => {
                                        const done = await act(`user-${u.id}`,
                                          () => updateProfileStatus(u.id, 'aktif'), { reload: 'users' });
                                        if (done) onToast(`Pengguna ${u.name || u.email} diaktifkan (terkonfirmasi database)`);
                                      }}>
                                      {ICONS.aktifkan}
                                    </button>
                                  ) : (
                                    <button type="button" className="btn btn-ghost" title="Blokir" aria-label="Blokir"
                                      disabled={!!busy}
                                      onClick={async () => {
                                        if (!window.confirm(`Blokir pengguna ${u.name || u.email}?`)) return;
                                        const done = await act(`user-${u.id}`,
                                          () => updateProfileStatus(u.id, 'diblokir'), { reload: 'users' });
                                        if (done) onToast(`Pengguna ${u.name || u.email} diblokir (terkonfirmasi database)`);
                                      }}>
                                      {ICONS.blokir}
                                    </button>
                                  )}
                                  <button type="button" className="btn btn-ghost" title="Hapus" aria-label="Hapus"
                                    disabled={!!busy}
                                    onClick={async () => {
                                      if (!window.confirm(`Hapus profil pengguna ${u.name || u.email} dari database?`)) return;
                                      const done = await act(`user-${u.id}`,
                                        () => deleteProfile(u.id), { reload: 'users' });
                                      if (done) onToast('Profil pengguna dihapus dari database');
                                    }}>
                                    {ICONS.hapus}
                                  </button>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        {section === 'categories' && (
          <>
            <h1>Kategori Buku</h1>
            {errorBox('categories', 'Kategori')}
            <p className="admin-sub">
              {catalog === null
                ? 'Jumlah buku di bawah baru dari buku terposting database; katalog Open Library masih dimuat.'
                : catalogError
                  ? catalogError
                  : 'Jumlah buku per kategori dari field kategori: buku terposting database + katalog Open Library 6 subjek terhitung (dedupe judul+penulis), sumber yang sama seperti Statistik. Rak (mis. Koleksi Baru) bukan kategori.'}
            </p>
            <form className="admin-inline-form" onSubmit={async (e) => {
              e.preventDefault();
              const name = newCategory.trim();
              if (!name) return;
              if (categoryNames.some((c) => c.toLowerCase() === name.toLowerCase())) {
                onToast('Kategori itu sudah ada.');
                return;
              }
              const done = await act('cat-add', () => saveCategory({ name }), { reload: 'categories' });
              if (done) { setNewCategory(''); onToast(`Kategori “${name}” ditambahkan ke database`); }
            }}>
              <input placeholder="Nama kategori baru…" value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={!!busy}>+ Tambah Kategori</button>
            </form>
            {categories === null || !bookCountsReady ? <p className="admin-sub" role="status">Memuat kategori dan hitungan katalog…</p> : (
              <div style={{ overflowX: 'auto' }}>
                <table className="admin-table category-table">
                  <thead><tr><th style={{ width: 36 }}>No</th><th>Kategori</th><th>Jumlah Buku</th><th>Aksi</th></tr></thead>
                  <tbody>
                    {categoryRows.filter((row) => match(row.label)).map((row, i) => {
                      const c = row.dbCategory;
                      return (
                      <tr key={row.label}>
                        <td>{i + 1}</td>
                        <td>{row.label}</td>
                        <td>{row.value} buku</td>
                        <td>
                          {c ? (
                          <span className="admin-user-actions">
                            <button type="button" className="btn btn-ghost" title="Edit Nama" aria-label="Edit Nama"
                              disabled={!!busy}
                              onClick={async () => {
                                const v = window.prompt('Nama kategori baru:', c.name);
                                if (!v || !v.trim() || v.trim() === c.name) return;
                                const done = await act(`cat-${c.name}`,
                                  () => saveCategory({ name: v.trim(), block: c.block }, c.name), { reload: 'categories' });
                                if (done) onToast('Kategori diubah di database');
                              }}>
                              {ICONS.edit}
                            </button>
                            <button type="button" className="btn btn-ghost" title="Hapus" aria-label="Hapus"
                              disabled={!!busy}
                              onClick={async () => {
                                if (!window.confirm(`Hapus kategori “${c.name}” dari database?`)) return;
                                const done = await act(`cat-${c.name}`,
                                  () => deleteCategory(c.name), { reload: 'categories' });
                                if (done) onToast(`Kategori “${c.name}” dihapus dari database`);
                              }}>
                              {ICONS.hapus}
                            </button>
                          </span>
                          ) : <span className="admin-sub">Katalog</span>}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {section === 'stats' && (
          <>
            <h1>Statistik Perpustakaan</h1>
            {errorBox('users', 'Data pengguna')}{errorBox('loans', 'Data pinjaman')}
            {errorBox('orders', 'Data pesanan')}{errorBox('books', 'Data buku')}
            {errorBox('proposals', 'Data usulan')}
            <section className="admin-stats">
              {stats.map(([label, value]) => (
                <article key={label} className="admin-stat-card">
                  <strong>{value}</strong>
                  <span>{label}</span>
                </article>
              ))}
              <article className="admin-stat-card">
                <strong>{loans ? formatRupiah(loans.reduce((s, l) => s + loanFineAmount(l, settings.finePerDay), 0)) : '…'}</strong>
                <span>Denda belum lunas</span>
              </article>
            </section>
            <h2>Buku per Kategori</h2>
            <p className="admin-sub">
              {catalog === null
                ? 'Katalog Open Library masih dimuat; angka sementara hanya dari buku terposting database.'
                : catalogError
                  ? catalogError
                  : 'Total katalog = buku terposting database terhitung + katalog Open Library 6 subjek terhitung (dedupe judul+penulis; yang disembunyikan admin tidak dihitung), sama seperti halaman Statistik.'}
            </p>
            {categoryBars.length === 0 ? (
              <p className="admin-sub">Belum ada buku terdata.</p>
            ) : (
              <div className="admin-bars">
                {categoryBars.map(([name, count]) => (
                  <div key={name} className="admin-bar-row">
                    <span>{name}</span>
                    <div className="admin-bar-track">
                      <div className="admin-bar-fill" style={{ width: `${(count / maxCategory) * 100}%` }} />
                    </div>
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
            )}
            <h2>Penulis Buku Database</h2>
            <p className="admin-sub">
              {books === null ? 'Memuat…'
                : [...new Set(books.map((b) => b.author).filter(Boolean))].join(', ')
                  || 'Belum ada penulis tercatat di database.'}
            </p>
          </>
        )}

        {section === 'settings' && (
          <div className="settings-layout">
            <h1>Pengaturan Perpustakaan</h1>
            {errorBox('settings', 'Pengaturan')}
            <section className="settings-export">
              <h2>Ekspor Data Database</h2>
              <p className="admin-sub">
                Unduh salinan JSON data database saat ini (pengguna, pinjaman, pesanan,
                usulan, buku, kategori, pengaturan). Hanya baca; tidak ada pulihkan dari berkas.
              </p>
              <div className="admin-user-actions">
                <button type="button" className="btn btn-primary" onClick={exportDbJson}>
                  Unduh Ekspor JSON
                </button>
              </div>
            </section>
            <form className="admin-form" onSubmit={async (e) => {
              e.preventDefault();
              const done = await act('settings', () => saveSettings({
                libraryName: settings.libraryName.trim() || 'PerpusKita',
                loanDays: Math.max(1, Number(settings.loanDays) || 14),
                finePerDay: Math.max(0, Number(settings.finePerDay) || 0),
                openHours: settings.openHours,
                announcement: settings.announcement,
                maintenance: Boolean(settings.maintenance),
              }));
              if (done) { setSettings(done); onToast('Pengaturan disimpan ke database'); }
            }}>
              <label>Nama perpustakaan
                <input value={settings.libraryName}
                  onChange={(e) => setSettings({ ...settings, libraryName: e.target.value })} />
              </label>
              <label>Lama pinjam (hari)
                <input type="number" min="1" value={settings.loanDays}
                  onChange={(e) => setSettings({ ...settings, loanDays: Number(e.target.value) })} />
              </label>
              <label>Denda per hari (Rp)
                <input type="number" min="0" step="500" value={settings.finePerDay}
                  onChange={(e) => setSettings({ ...settings, finePerDay: Number(e.target.value) })} />
              </label>
              <label>Pengumuman di beranda (kosongkan bila tidak ada)
                <input placeholder="Mis. Libur semester 25 Des–1 Jan"
                  value={settings.announcement}
                  onChange={(e) => setSettings({ ...settings, announcement: e.target.value })} />
              </label>
              <label className="admin-check">
                <input type="checkbox" checked={Boolean(settings.maintenance)}
                  onChange={(e) => setSettings({ ...settings, maintenance: e.target.checked })} />
                Mode pemeliharaan (tutup situs publik sementara)
              </label>
              <label>Jam buka
                <input value={settings.openHours}
                  onChange={(e) => setSettings({ ...settings, openHours: e.target.value })} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy === 'settings'}>
                {busy === 'settings' ? 'Menyimpan…' : 'Simpan Pengaturan'}
              </button>
            </form>
            <div className="settings-cards">
              <div className="admin-card">
                <h3>Impor Katalog CSV</h3>
                <p className="admin-sub">Judul,Penulis,Kategori,Harga per baris. Buku langsung terposting ke database.</p>
                <input type="file" accept=".csv" aria-label="Impor Katalog CSV" disabled={!!busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) importCsv(f);
                    e.target.value = '';
                  }} />
              </div>
            </div>
          </div>
        )}

        {section === 'activity' && (
          <>
            <h1>Catatan Aktivitas</h1>
            {errorBox('activity', 'Catatan aktivitas')}
            {activity === null ? <p className="admin-sub" role="status">Memuat aktivitas dari database…</p>
              : activity.filter((a) => match(`${a.actor} ${a.action}`)).length === 0
                ? <p className="admin-sub">Belum ada aktivitas tercatat di database.</p> : (
                  <ul className="admin-list">
                    {activity.filter((a) => match(`${a.actor} ${a.action}`)).map((a, i) => (
                      <li key={`${a.at}-${i}`}>
                        <span>{a.actor} — {a.action}</span>
                        <small>{tanggalJam(a.at)}</small>
                      </li>
                    ))}
                  </ul>
                )}
          </>
        )}

        {section === 'profile' && (
          <>
            <h1>Profil Admin</h1>
            <section className="admin-profile-card">
              {user.photo ? (
                <img loading="lazy" className="admin-profile-photo" src={user.photo} alt="Foto profil admin" />
              ) : (
                <span className="admin-profile-photo admin-avatar-fallback">{(user.name || 'A').slice(0, 1).toUpperCase()}</span>
              )}
              <label className="btn btn-primary">
                Ganti Foto Profil
                <input type="file" accept="image/*" hidden onChange={onPhoto} />
              </label>
              <label className="admin-field">Nama admin
                <input value={profileName} onChange={(e) => setProfileName(e.target.value)} />
              </label>
              <p className="admin-sub">{user.email} · peran ADMIN</p>
              <button type="button" className="btn btn-primary" disabled={!!busy}
                onClick={async () => {
                  const done = await act('profile', () => updateProfile({ name: profileName.trim() || user.name }));
                  if (done !== undefined) onToast('Profil admin disimpan');
                }}>
                Simpan Profil
              </button>
              <hr className="admin-divider" />
              <label className="admin-field">Kata sandi lama
                <input type="password" value={passwords.old}
                  onChange={(e) => setPasswords({ ...passwords, old: e.target.value })} />
              </label>
              <label className="admin-field">Kata sandi baru
                <input type="password" value={passwords.next}
                  onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} />
              </label>
              <button type="button" className="btn btn-ghost" disabled={!!busy}
                onClick={async () => {
                  const done = await act('password',
                    () => changePassword({ currentPassword: passwords.old, newPassword: passwords.next }));
                  if (done !== undefined) {
                    setPasswords({ old: '', next: '' });
                    onToast('Kata sandi berhasil diperbarui.');
                  }
                }}>
                Ganti Kata Sandi
              </button>
            </section>
          </>
        )}

        {detailUsulan && (
          <AppDialog label="Detail Usulan" onClose={() => setDetailUsulan(null)}>
            <div className="modal-card">
              <h2>Detail Usulan</h2>
              <p><b>{detailUsulan.title}</b></p>
              <p>Penulis: {detailUsulan.author || '-'}</p>
              <p>Penerbit: {detailUsulan.publisher || '-'}</p>
              <p>Pengusul: {detailUsulan.proposer || '-'}</p>
              <p>Alasan: {detailUsulan.reason || '-'}</p>
              <p>Status: {(detailUsulan.status || 'menunggu').toUpperCase()}</p>
              <button type="button" className="btn btn-primary" onClick={() => setDetailUsulan(null)}>Tutup</button>
            </div>
          </AppDialog>
        )}

        {actionModal && (
          <AppDialog
            label={actionModal.type === 'modprice' ? 'Setujui Buku' : actionModal.type === 'price' ? 'Atur Harga' : actionModal.type === 'discount' ? 'Pasang Diskon' : 'Edit Judul'}
            onClose={() => setActionModal(null)}>
            <div className="modal-card">
              <h2>{actionModal.type === 'modprice' ? 'Setujui Buku' : actionModal.type === 'price' ? 'Atur Harga' : actionModal.type === 'discount' ? 'Pasang Diskon' : 'Edit Judul'}</h2>
              <p>{actionModal.book.title}</p>
              <label>
                {actionModal.type === 'discount' ? 'Diskon (%)'
                  : actionModal.type === 'modprice' ? 'Harga final (Rp), 0 = gratis'
                    : actionIsNumber ? 'Harga (Rp), 0 = gratis' : 'Judul buku'}
                <input type={actionIsNumber ? 'number' : 'text'} min={actionIsNumber ? 0 : undefined}
                  max={actionModal.type === 'discount' ? 90 : undefined} value={actionModal.value}
                  onChange={(e) => setActionModal({ ...actionModal, value: e.target.value })} />
              </label>
              {actionModal.type === 'modprice' && (
                <label>Rak tujuan
                  <select value={actionModal.shelf}
                    onChange={(e) => setActionModal({ ...actionModal, shelf: e.target.value })}>
                    {[...new Set([...RAK, actionModal.shelf])].filter(Boolean)
                      .map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>
              )}
              <div className="admin-user-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setActionModal(null)}>Batal</button>
                <button type="button" className="btn btn-primary" disabled={!actionValueValid || !!busy}
                  onClick={submitActionModal}>
                  {actionModal.type === 'modprice' ? 'Setujui & Posting' : 'Simpan'}
                </button>
              </div>
            </div>
          </AppDialog>
        )}
      </main>
    </div>
  );
}
