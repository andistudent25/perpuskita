// ============================================================
// pages/AdminDashboard.jsx — dashboard admin lengkap & tersendiri.
// Tanpa header/footer publik. Admin mengontrol semuanya:
// ringkasan, pinjaman, buku (tambah/edit/hapus), pesanan,
// persetujuan usulan, pengguna, statistik, pengaturan,
// catatan aktivitas, dan profil admin (foto + kata sandi).
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useBorrow, formatRupiah, loanFine } from '../context/BorrowContext.jsx';
import {
  readJson, writeJson, getSettings, logActivity, getCategories, getCoupons, saveCoupons,
  ORDERS_KEY, PROPOSALS_KEY, SETTINGS_KEY, ACTIVITY_KEY,
  CATEGORIES_KEY, LOGIN_HISTORY_KEY,
} from '../services/store.js';


export default function AdminDashboard({ onNavigate, onToast, theme, onToggleTheme }) {
  const { user, logout, updateProfile } = useAuth();
  const { loans, cart, items: borrowQueue, returnLoan, extendLoan } = useBorrow();
  const [section, setSection] = useState('overview');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState(() => readJson('perpuskita-users', []));
  const [books, setBooks] = useState(() => readJson('perpuskita-custom-books', []));
  const [orders, setOrders] = useState(() => readJson(ORDERS_KEY, []));
  const [proposals, setProposals] = useState(() => readJson(PROPOSALS_KEY, []));
  const [settings, setSettings] = useState(getSettings);
  const [activity] = useState(() => readJson(ACTIVITY_KEY, []));
  const [profileName, setProfileName] = useState(user?.name || '');
  const [passwords, setPasswords] = useState({ old: '', next: '' });
  const [bookForm, setBookForm] = useState(null);
  const [categories, setCategories] = useState(getCategories);
  const [newCategory, setNewCategory] = useState('');
  const [showNotif, setShowNotif] = useState(false);
  const [detailUsulan, setDetailUsulan] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [overrides, setOverrides] = useState(() => readJson('perpuskita-catalog-overrides', {}));
  useEffect(() => {
    import('../services/api.js').then(({ fetchBooksBySubject }) =>
      Promise.all(['programming','science','history','fiction','business','art'].map((c) => fetchBooksBySubject(c).catch(() => [])))
        .then((all) => setCatalog(all.flat().slice(0, 60))));
  }, []);
  const saveOverride = (id, patch) => {
    const next = { ...overrides, [id]: { ...(overrides[id] || {}), ...patch } };
    setOverrides(next); writeJson('perpuskita-catalog-overrides', next); onToast('Kontrol buku disimpan');
    import('../services/supabase.js').then(async ({ supabase }) => {
      if (!supabase) return;
      const o = next[id] || {};
      await supabase.from('catalog_overrides').upsert({ book_id: String(id), price: o.price ?? null, discount: o.discount || 0, hidden: !!o.hidden });
    }).catch(() => {});
  };
  const [loginHistory] = useState(() => readJson(LOGIN_HISTORY_KEY, []));

  // Usulan dari database Supabase digabung ke daftar admin.
  useEffect(() => {
    (async () => {
      try {
        const { supabase } = await import('../services/supabase.js');
        if (!supabase) return;
        const { data } = await supabase.from('proposals').select('*').order('created_at', { ascending: false });
        if (!data?.length) return;
        setProposals((local) => {
          const seen = new Set(local.map((p) => `${p.judul}|${p.namaPengusul}`));
          const fromDb = data
            .filter((d) => !seen.has(`${d.title}|${d.proposer}`))
            .map((d) => ({ id: d.id, at: d.created_at, judul: d.title, penulis: d.author, namaPengusul: d.proposer, alasan: d.reason, status: d.status }));
          return [...fromDb, ...local];
        });
      } catch { /* offline */ }
    })();
  }, []);

  // Pintasan keyboard: 1-9 dan 0 untuk pindah menu admin.
  useEffect(() => {
    const keys = ['overview','loans','books','orders','proposals','users','categories','stats','settings','activity'];
    const onKey = (e) => {
      if (e.target.matches('input, textarea, select')) return;
      const idx = e.key === '0' ? 9 : Number(e.key) - 1;
      if (idx >= 0 && idx < keys.length) setSection(keys[idx]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Kunci sesi otomatis: admin keluar setelah 15 menit tidak aktif.
  useEffect(() => {
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        logout();
        onToast('Sesi admin dikunci otomatis (15 menit tidak aktif) 🔐');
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
  }, []); // null | {id?,title,author,category,free,price,cover}

  const revenue = orders
    .filter((o) => o.status !== 'dibatalkan')
    .reduce((sum, o) => sum + o.total, 0);
  const pendingProposals = proposals.filter((p) => p.status === 'menunggu').length;
  const activeLoans = loans.filter((l) => !l.returned);
  const overdueLoans = activeLoans.filter(
    (l) => l.dueDate && new Date(l.dueDate) < new Date(),
  );
  const notifications = [
    ...books
      .filter((b) => b.status === 'menunggu' || b.status === 'proses')
      .map((b) => `↑ Upload baru “${b.title}” dari ${b.owner || 'pengguna'} — harga diajukan ${formatRupiah(b.proposedPrice || 0)}, menunggu keputusan admin`),
    ...proposals.filter((p) => p.status === 'menunggu')
      .map((p) => `Usulan baru: “${p.judul}” dari ${p.namaPengusul}`),
    ...orders.filter((o) => o.status === 'menunggu')
      .map((o) => `Pesanan #${o.id} dari ${o.buyer} menunggu`),
    ...overdueLoans.map((l) => `⚠ Pinjaman “${l.title}” lewat tenggat`),
  ];

  function exportCsv(filename, rows) {
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Data diunduh: ${filename} ↓`);
  }

  const stats = [
    ['● Pengguna terdaftar', users.length],
    ['Pinjaman aktif', activeLoans.length],
    ['Buku koleksi upload', books.length],
    ['Pesanan', orders.length],
    ['Rp Pendapatan', formatRupiah(revenue)],
    ['Usulan menunggu', pendingProposals],
  ];

  const categoryCounts = useMemo(() => {
    const counts = {};
    books.forEach((b) => {
      const c = b.category || b.shelf || 'Koleksi Umum';
      counts[c] = (counts[c] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [books]);
  const maxCategory = Math.max(1, ...categoryCounts.map(([, n]) => n));

  function save(key, setter, next, activityText) {
    setter(next);
    writeJson(key, next);
    if (activityText) logActivity(user.name, activityText);
  }
  const saveUsers = (next, text) => save('perpuskita-users', setUsers, next, text);
  const saveBooks = (next, text) => save('perpuskita-custom-books', setBooks, next, text);
  const saveOrders = (next, text) => save(ORDERS_KEY, setOrders, next, text);
  const saveProposals = (next, text) => save(PROPOSALS_KEY, setProposals, next, text);

  function onPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateProfile({ photo: reader.result });
      onToast('Foto profil admin diperbarui 📸');
    };
    reader.readAsDataURL(file);
  }

  function submitBook(e) {
    e.preventDefault();
    const status = e.nativeEvent.submitter?.value || 'posted';
    const data = {
      title: bookForm.title.trim(),
      authors: [bookForm.author.trim()],
      category: bookForm.category,
      shelf: bookForm.category,
      free: bookForm.free,
      price: bookForm.free ? 0 : Number(bookForm.price) || 0,
      cover: bookForm.cover || bookForm.coverData || null,
      status,
    };
    if (bookForm.id) {
      saveBooks(
        books.map((b) => (b.id === bookForm.id ? { ...b, ...data } : b)),
        `Mengedit buku “${data.title}”`,
      );
      onToast(`Buku “${data.title}” diperbarui ✓`);
    } else {
      saveBooks(
        [{ id: `book-${Date.now()}`, ...data }, ...books],
        `Menambah buku “${data.title}”`,
      );
      onToast(`Buku “${data.title}” ditambahkan`);
    }
    setBookForm(null);
  }

  const match = (text) => text.toLowerCase().includes(query.toLowerCase());
  const shownBooks = books.filter((b) => match(`${b.title} ${b.authors?.join(' ')}`));
  const shownUsers = users.filter((u) => match(`${u.name} ${u.email}`));
  const shownOrders = orders.filter((o) => match(`${o.buyer} ${o.email} ${o.status}`));
  const shownLoans = loans.filter((l) => match((l.books || []).map((b) => b.title).join(' ') || l.title || ''));

  const MENU = [
    ['overview', 'Ringkasan'],
    ['loans', `Daftar Pinjam Buku`],
    ['books', 'Kelola Buku'],
    ['orders', 'Pesanan & Pendapatan'],
    ['proposals', `Usulan Buku${pendingProposals ? ` (${pendingProposals})` : ''}`],
    ['users', '● Pengguna'],
    ['categories', 'Kategori Buku'],
    ['stats', '▥ Statistik'],
    ['settings', '⚙ Pengaturan'],
    ['activity', '◷ Catatan Aktivitas'],
    ['profile', 'Profil Admin'],
  ];

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand"><img loading="lazy" src="/logo-perpuskita.svg" alt="Logo PerpusKita" width="30" height="30" /> <span>Perpus<em>Kita</em></span></div>
        <div className="admin-profile-chip">
          {user.photo ? (
            <img loading="lazy" src={user.photo} alt="Foto profil admin" />
          ) : (
            <span className="admin-avatar-fallback">🛡️</span>
          )}
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
            <small className="admin-role">ADMIN</small>
          </div>
        </div>
        <button
          type="button"
          className="admin-notif-btn"
          onClick={() => setShowNotif((v) => !v)}
        >
          Notifikasi{notifications.length ? ` (${notifications.length})` : ''}
        </button>
        {showNotif && (
          <ul className="admin-notif-list">
            {notifications.length === 0 ? (
              <li>Tidak ada notifikasi baru.</li>
            ) : (
              notifications.map((n, i) => <li key={i}>{n}</li>)
            )}
          </ul>
        )}
        <nav className="admin-menu" aria-label="Menu admin">
          {MENU.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={section === key ? 'admin-menu-active' : ''}
              onClick={() => { setSection(key); setQuery(''); }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-foot">
          <button type="button" onClick={onToggleTheme}>
            {theme === 'dark' ? '☀ Tema Terang' : '☾ Tema Gelap'}
          </button>
          <button type="button" onClick={() => onNavigate('home')}>Jelajahi Beranda</button>
          <button
            type="button"
            onClick={() => {
              logout();
              onToast('Admin sudah keluar. Sampai jumpa 👋');
              onNavigate('home');
            }}
          >
            ➜ Keluar
          </button>
        </div>
      </aside>

      <main className="admin-main">
        {section === 'overview' && (
          <>
            <h1>Ringkasan Perpustakaan</h1>
            <p className="admin-sub">Kontrol penuh {settings.libraryName} dari satu tempat.</p>
            <section className="admin-stats">
              {stats.map(([label, value]) => (
                <article key={label} className="admin-stat-card">
                  <strong>{value}</strong>
                  <span>{label}</span>
                </article>
              ))}
            </section>
            {overdueLoans.length > 0 && (
              <>
                <h2 className="admin-overdue-title">⚠ Lewat Tenggat ({overdueLoans.length})</h2>
                <ul className="admin-list admin-overdue-list">
                  {overdueLoans.map((l) => (
                    <li key={l.id}>
                      <span>{(l.books || []).map((b) => b.title).join(', ') || l.title}</span>
                      <small>
                        tenggat {new Date(l.dueDate).toLocaleDateString('id-ID')}
                        {loanFine(l) > 0 ? ` · denda ${formatRupiah(loanFine(l))}` : ''}
                      </small>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h2>Pinjaman Terbaru</h2>
            {loans.length === 0 ? (
              <p className="admin-sub">Belum ada pinjaman.</p>
            ) : (
              <ul className="admin-list">
                {loans.slice(-5).reverse().map((l, i) => (
                  <li key={i}>
                    <span>{(l.books || []).map((b) => b.title).join(', ') || l.title}</span>
                    <small>{l.returned ? 'Sudah kembali' : 'Sedang dipinjam'}</small>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {section !== 'overview' && section !== 'profile' && section !== 'settings' && (
          <input
            className="admin-search"
            placeholder="⌕ Cari di daftar ini…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}

        {section === 'loans' && (
          <>
            <h1>Daftar Pinjam Buku</h1>
            <p className="admin-sub">Tandai kembali, perpanjang, dan pantau denda.</p>
            <button type="button" className="btn btn-ghost admin-add-btn"
              onClick={() => exportCsv('daftar-pinjaman.csv', [
                ['Judul', 'Status', 'Tenggat', 'Denda'],
                ...loans.map((l) => [l.title, l.returned ? 'Kembali' : 'Dipinjam', l.dueDate || '', loanFine(l)]),
              ])}>
              ↓ Ekspor CSV
            </button>
            <button type="button" className="btn btn-ghost admin-add-btn" onClick={() => window.print()}>
              ⎙ Cetak Laporan
            </button>
            {borrowQueue.length > 0 && (
              <>
                <h2>Antrean Daftar Pinjam Pengguna ({borrowQueue.length})</h2>
                <ul className="admin-list">
                  {borrowQueue.map((b) => (
                    <li key={b.id}><span>{b.title} <small>· menunggu diproses</small></span></li>
                  ))}
                </ul>
              </>
            )}
            {shownLoans.length === 0 ? (
              <p className="admin-sub">Belum ada pinjaman aktif.</p>
            ) : (
              <ul className="admin-list">
                {shownLoans.map((l) => {
                  const fine = loanFine(l);
                  return (
                    <li key={l.id}>
                      <span>
                        {(l.books || []).map((b) => b.title).join(', ') || l.title}
                        <small>
                          {' '}· {l.returned ? '✓ Sudah kembali' : '… Sedang dipinjam'}
                          {l.dueDate ? ` · tenggat ${new Date(l.dueDate).toLocaleDateString('id-ID')}` : ''}
                          {fine > 0 ? ` · denda ${formatRupiah(fine)}` : ''}
                        </small>
                      </span>
                      {!l.returned && (
                        <span className="admin-user-actions">
                          <button type="button" className="btn btn-ghost"
                            onClick={() => { extendLoan(l.id); onToast('Pinjaman diperpanjang 7 hari'); }}>
                            » Perpanjang
                          </button>
                          <button type="button" className="btn btn-primary"
                            onClick={() => { returnLoan(l.id); logActivity(user.name, `Menandai kembali “${l.title}”`); onToast('Buku ditandai sudah kembali ✓'); }}>
                            ↩ Sudah Kembali
                          </button>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {section === 'books' && (
          <>
            <h1>Kelola Buku</h1>
            <p className="admin-sub">
              Katalog publik memuat 144 judul dari Open Library (6 kategori × 24).
              Di bawah ini buku koleksi lokal yang diunggah admin/pengguna ({books.length} buku)
              dan bisa ditambah, diubah, atau dihapus.
            </p>
            <p className="admin-sub">Kontrol penuh katalog publik ({catalog.length} buku tampil): atur harga, diskon, draft (sembunyikan), atau posting kembali.</p>
            <ul className="admin-list">
              {catalog.filter((b) => match(`${b.title} ${(b.authors||[]).join(' ')}`)).map((b) => {
                const ov = overrides[b.id] || {};
                return (
                  <li key={b.id}>
                    <span>{b.title}<small> · {(b.authors||[]).join(', ')} · {ov.hidden ? 'DRAFT (tersembunyi)' : 'TERPOSTING'}{ov.price != null ? ` · harga ${formatRupiah(ov.price)}` : ''}{ov.discount ? ` · diskon ${ov.discount}%` : ''}</small></span>
                    <span className="admin-user-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => { const v = window.prompt('Harga baru (Rp, 0 = gratis):', ov.price ?? 50000); if (v !== null) saveOverride(b.id, { price: Math.max(0, Number(v) || 0) }); }}>Atur Harga</button>
                      <button type="button" className="btn btn-ghost" onClick={() => { const v = window.prompt('Diskon persen 0-90:', ov.discount || 0); if (v !== null) saveOverride(b.id, { discount: Math.min(90, Math.max(0, Number(v) || 0)) }); }}>Diskon</button>
                      {ov.hidden
                        ? <button type="button" className="btn btn-primary" onClick={() => saveOverride(b.id, { hidden: false })}>Posting ke Produk</button>
                        : <button type="button" className="btn btn-ghost" onClick={() => saveOverride(b.id, { hidden: true })}>Simpan Draft</button>}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="admin-sub">Tambah, edit, dan hapus buku koleksi upload.</p>
            {!bookForm && (
              <button
                type="button"
                className="btn btn-primary admin-add-btn"
                onClick={() => setBookForm({ title: '', author: '', category: 'Koleksi Umum', free: true, price: 50000, cover: null })}
              >
                + Tambah Buku Baru
              </button>
            )}
            {bookForm && (
              <form className="admin-form" onSubmit={submitBook}>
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
                    {categories.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label>Jenis
                  <select value={bookForm.free ? 'gratis' : 'berbayar'}
                    onChange={(e) => setBookForm({ ...bookForm, free: e.target.value === 'gratis' })}>
                    <option value="gratis">○ Gratis dibaca</option>
                    <option value="berbayar">Rp E-book berbayar</option>
                  </select>
                </label>
                {!bookForm.free && (
                  <label>Harga (Rp)
                    <input type="number" min="0" step="1000" value={bookForm.price}
                      onChange={(e) => setBookForm({ ...bookForm, price: e.target.value })} />
                  </label>
                )}
                <label>Sampul (opsional)
                  <input type="file" accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setBookForm((f) => ({ ...f, cover: reader.result }));
                      reader.readAsDataURL(file);
                    }} />
                </label>
                <div className="admin-user-actions">
                  <button type="submit" value="draft" className="btn btn-ghost">
                    Simpan Draft
                  </button>
                  <button type="submit" value="posted" className="btn btn-primary">
                    ↑ Posting ke Publik
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setBookForm(null)}>
                    Batal
                  </button>
                </div>
              </form>
            )}
            {shownBooks.length === 0 ? (
              <p className="admin-sub">Belum ada buku koleksi yang cocok.</p>
            ) : (
              <ul className="admin-list">
                {shownBooks.map((b) => (
                  <li key={b.id}>
                    <span>
                      {b.cover && <img loading="lazy" className="admin-user-photo" src={b.cover} alt="" />}{' '}
                      {b.title}
                      <small> · {b.authors?.join(', ') || '—'} · {b.category || b.shelf || 'Koleksi Umum'} · {b.free ? 'GRATIS' : formatRupiah(b.price || 0)} · {b.status === 'draft' ? 'DRAFT' : b.status === 'menunggu' ? 'MENUNGGU CEK ADMIN' : b.status === 'proses' ? 'SEDANG DIPROSES' : b.status === 'ditolak' ? 'DITOLAK' : 'TERPOSTING'}{b.owner ? ` · upload ${b.owner}` : ''}{b.proposedPrice ? ` · harga usulan ${formatRupiah(b.proposedPrice)}` : ''}</small>
                    </span>
                    <span className="admin-user-actions">
                      {(b.status === 'menunggu' || b.status === 'proses') && (
                        <>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => {
                              saveBooks(books.map((x) => x.id === b.id ? { ...x, status: 'proses' } : x),
                                `Memproses upload “${b.title}”`);
                              onToast(`“${b.title}” ditandai sedang diproses — user dapat notifikasi ◷`);
                            }}>
                            ◷ Proses
                          </button>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => {
                              const harga = window.prompt(
                                `Atur harga final “${b.title}” (Rp). Usulan user: ${formatRupiah(b.proposedPrice || 0)}`,
                                String(b.proposedPrice || b.price || 0));
                              if (harga === null) return;
                              const final = Math.max(0, Number(harga) || 0);
                              saveBooks(books.map((x) => x.id === b.id
                                ? { ...x, price: final, free: final === 0 } : x),
                                `Mengatur harga “${b.title}” jadi ${formatRupiah(final)}`);
                              onToast(`Harga “${b.title}” diatur ${formatRupiah(final)}`);
                            }}>
                            Rp Atur Harga
                          </button>
                          <select aria-label="Pilih rak tujuan"
                            value={b.shelf || b.category || 'Koleksi Umum'}
                            onChange={(e) => saveBooks(
                              books.map((x) => x.id === b.id
                                ? { ...x, shelf: e.target.value, category: e.target.value } : x),
                              `Memilih rak ${e.target.value} untuk “${b.title}”`)}>
                            {['Koleksi Baru','Pemrograman','Sains','Sejarah','Fiksi','Koleksi Umum','Sastra']
                              .map((r) => <option key={r} value={r}>Rak: {r}</option>)}
                          </select>
                          <button type="button" className="btn btn-primary"
                            onClick={() => {
                              saveBooks(books.map((x) => x.id === b.id ? { ...x, status: 'posted' } : x),
                                `Menyetujui & memposting “${b.title}”`);
                              onToast(`“${b.title}” disetujui dan terposting ke publik ↑`);
                            }}>
                            ✓ Setuju & Posting
                          </button>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => {
                              saveBooks(books.map((x) => x.id === b.id ? { ...x, status: 'ditolak' } : x),
                                `Menolak upload “${b.title}”`);
                              onToast(`“${b.title}” ditolak — user dapat notifikasi`);
                            }}>
                            ✕ Tolak
                          </button>
                        </>
                      )}
                      <button type="button" className="btn btn-ghost"
                        onClick={() => setBookForm({
                          id: b.id, title: b.title, author: b.authors?.[0] || '',
                          category: b.category || b.shelf || 'Koleksi Umum',
                          free: b.free !== false, price: b.price || 50000, cover: b.cover || null,
                        })}>
                        ✎ Edit
                      </button>
                      <button type="button" className="btn btn-ghost"
                        onClick={() => {
                          saveBooks(books.filter((x) => x.id !== b.id), `Menghapus buku “${b.title}”`);
                          onToast(`Buku “${b.title}” dihapus`);
                        }}>
                        ✕ Hapus
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {section === 'orders' && (
          <>
            <h1>Pesanan & Pendapatan</h1>
            <p className="admin-sub">Total pendapatan: <strong>{formatRupiah(revenue)}</strong> dari {orders.length} pesanan.</p>
            <button type="button" className="btn btn-ghost admin-add-btn"
              onClick={() => exportCsv('pesanan.csv', [
                ['Nomor', 'Pembeli', 'Email', 'Buku', 'Total', 'Status', 'Waktu'],
                ...orders.map((o) => [o.id, o.buyer, o.email, o.books.map((b) => b.title).join('; '), o.total, o.status, o.at]),
              ])}>
              ↓ Ekspor CSV
            </button>
            {shownOrders.length === 0 ? (
              <p className="admin-sub">Belum ada pesanan yang cocok.</p>
            ) : (
              <ul className="admin-list">
                {shownOrders.map((o) => (
                  <li key={`${o.id}-${o.at}`}>
                    <span>
                      #{o.id} · {o.buyer} <small>· {o.email}</small>
                      <small> · {o.books.map((b) => b.title).join(', ')}</small>
                      <small> · {new Date(o.at).toLocaleString('id-ID')}</small>
                    </span>
                    <span className="admin-user-actions">
                      <strong>{formatRupiah(o.total)}</strong>
                      <select
                        value={o.status}
                        onChange={(e) => {
                          saveOrders(
                            orders.map((x) => (x.id === o.id && x.at === o.at ? { ...x, status: e.target.value } : x)),
                            `Mengubah status pesanan #${o.id} jadi ${e.target.value}`,
                          );
                          onToast(`Pesanan #${o.id}: ${e.target.value}`);
                        }}
                      >
                        <option value="menunggu">… Menunggu</option>
                        <option value="selesai">✓ Selesai</option>
                        <option value="dibatalkan">✕ Dibatalkan</option>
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
            <p className="admin-sub">Usulan dari pengguna: setujui untuk pengadaan, atau tolak.</p>
            {proposals.length === 0 ? (
              <p className="admin-sub">Belum ada usulan masuk.</p>
            ) : (
              <ul className="admin-list">
                {proposals
                  .filter((p) => match(`${p.judul} ${p.penulis} ${p.namaPengusul}`))
                  .map((p) => (
                    <li key={`${p.id}-${p.at}`}>
                      <span>
                        {p.judul} <small>· {p.penulis} · diusulkan {p.namaPengusul}</small>
                        {p.alasan && <small> · “{p.alasan}”</small>}
                        <small> · status: {p.status}</small>
                      </span>
                      <span className="admin-user-actions">
                          <button type="button" className="btn btn-ghost"
                            onClick={() => setDetailUsulan(detailUsulan === `${p.id}-${p.at}` ? null : `${p.id}-${p.at}`)}>
                            Lihat Detail
                          </button>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => {
                              saveProposals(proposals.filter((x) => !(x.id === p.id && x.at === p.at)), `Menghapus usulan "${p.judul}"`);
                              onToast('Usulan dihapus');
                            }}>
                            Hapus
                          </button>
                      </span>
                      {detailUsulan === `${p.id}-${p.at}` && (
                        <p className="muted">Judul: {p.judul} · Penulis: {p.penulis} · Pengusul: {p.namaPengusul} · Alasan: {p.alasan || '-'} · Status: {p.status}</p>
                      )}
                      {(p.status === 'menunggu' || !p.status) && (
                        <span className="admin-user-actions">
                          <button type="button" className="btn btn-primary"
                            onClick={() => {
                              saveProposals(
                                proposals.map((x) => (x.id === p.id && x.at === p.at ? { ...x, status: 'disetujui' } : x)),
                                `Menyetujui usulan “${p.judul}”`,
                              );
                              onToast(`Usulan “${p.judul}” disetujui ✓`);
                            }}>
                            ✓ Setujui
                          </button>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => {
                              saveProposals(
                                proposals.map((x) => (x.id === p.id && x.at === p.at ? { ...x, status: 'ditolak' } : x)),
                                `Menolak usulan “${p.judul}”`,
                              );
                              onToast(`Usulan “${p.judul}” ditolak`);
                            }}>
                            ✕ Tolak
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </>
        )}

        {section === 'users' && (
          <>
            <h1>Pengguna</h1>
            <p className="admin-sub">Semua akun yang terdaftar.</p>
            <button type="button" className="btn btn-ghost admin-add-btn"
              onClick={() => exportCsv('pengguna.csv', [
                ['Nama', 'Email', 'Peran'],
                ...users.map((u) => [u.name, u.email, u.role]),
              ])}>
              ↓ Ekspor CSV
            </button>
            <ul className="admin-list">
              {shownUsers.map((u) => (
                <li key={u.id}>
                  <span>
                    {u.photo ? <img loading="lazy" className="admin-user-photo" src={u.photo} alt="" /> : '◉'}{' '}
                    {u.name} <small>· {u.email}</small>
                  </span>
                  <span className="admin-user-actions">
                    <small className="admin-role">{u.role.toUpperCase()}</small>
                    {u.id !== user.id && (
                      <>
                        <button type="button" className="btn btn-ghost"
                          onClick={() => {
                            saveUsers(
                              users.map((x) => (x.id === u.id ? { ...x, role: x.role === 'admin' ? 'user' : 'admin' } : x)),
                              `Mengubah peran ${u.name}`,
                            );
                            onToast(`Peran ${u.name} diubah`);
                          }}>
                          {u.role === 'admin' ? 'Jadikan User' : 'Jadikan Admin'}
                        </button>
                        <button type="button" className="btn btn-ghost"
                          onClick={() => {
                            saveUsers(users.filter((x) => x.id !== u.id), `Menghapus akun ${u.name}`);
                            onToast(`Akun ${u.name} dihapus`);
                          }}>
                          ✕
                        </button>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {section === 'categories' && (
          <>
            <h1>Kategori Buku</h1>
            <p className="admin-sub">Kategori yang bisa dipilih saat menambah buku.</p>
            <form
              className="admin-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newCategory.trim();
                if (!name || categories.includes(name)) return;
                const next = [...categories, name];
                setCategories(next);
                writeJson(CATEGORIES_KEY, next);
                logActivity(user.name, `Menambah kategori “${name}”`);
                setNewCategory('');
                onToast(`Kategori “${name}” ditambahkan`);
              }}
            >
              <input
                placeholder="Nama kategori baru…"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">+ Tambah Kategori</button>
            </form>
            <ul className="admin-list">
              {categories
                .filter((c) => match(c))
                .map((c) => (
                  <li key={c}>
                    <span>{c}</span>
                    <span className="admin-user-actions">
                      <small>{books.filter((b) => (b.category || b.shelf) === c).length} buku</small>
                      <button type="button" className="btn btn-ghost"
                        onClick={() => {
                          const next = categories.filter((x) => x !== c);
                          setCategories(next);
                          writeJson(CATEGORIES_KEY, next);
                          logActivity(user.name, `Menghapus kategori “${c}”`);
                          onToast(`Kategori “${c}” dihapus`);
                        }}>
                        ✕ Hapus
                      </button>
                    </span>
                  </li>
                ))}
            </ul>
          </>
        )}

        {section === 'stats' && (
          <>
            <h1>Statistik Perpustakaan</h1>
            <p className="admin-sub">Ter-update otomatis dari data yang tercatat.</p>
            <section className="admin-stats">
              {stats.map(([label, value]) => (
                <article key={label} className="admin-stat-card">
                  <strong>{value}</strong>
                  <span>{label}</span>
                </article>
              ))}
            </section>
            <h2>Buku per Kategori</h2>
            {categoryCounts.length === 0 ? (
              <p className="admin-sub">Belum ada buku koleksi.</p>
            ) : (
              <div className="admin-bars">
                {categoryCounts.map(([name, count]) => (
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
            <h2>Penulis Koleksi</h2>
            <p className="admin-sub">
              {[...new Set(books.flatMap((b) => b.authors || []))].join(', ') || 'Belum ada penulis tercatat.'}
            </p>
          </>
        )}

        {section === 'settings' && (
          <>
            <h1>Pengaturan Perpustakaan</h1>
              <div className="admin-card"><h3>Kupon Promo</h3>
              <p className="admin-sub">{getCoupons().map((c)=>`${c.code} (${c.percent}%)`).join(', ')||'Belum ada kupon.'}</p>
              <button type="button" className="btn btn-ghost" onClick={() => { const code=window.prompt('Kode kupon:'); if(!code) return; const percent=Number(window.prompt('Diskon persen 1-90:','10'))||0; if(percent<1||percent>90){onToast('Diskon 1-90%');return;} saveCoupons([...getCoupons(),{code:code.trim().toUpperCase(),percent}]); onToast('Kupon dibuat'); }}>Buat Kupon</button>
              <h3>Impor Katalog CSV</h3><p className="admin-sub">Judul,Penulis,Kategori,Harga per baris</p>
              <input type="file" accept=".csv" onChange={(e)=>{const f=e.target.files?.[0]; if(!f) return; f.text().then((t)=>{const rows=t.split('\n').map((r)=>r.trim()).filter(Boolean); const imp=rows.map((r,i)=>{const [title,author,category,price]=r.split(',').map((x)=>(x||'').trim()); return {id:`csv-${Date.now()}-${i}`,title,author,category:category||'Koleksi Umum',shelf:category||'Koleksi Umum',free:!(Number(price)>0),price:Number(price)||0,status:'posted',owner:'admin'};}).filter((b)=>b.title); saveBooks([...imp,...books],'Impor CSV'); onToast(`${imp.length} buku terimpor`);});}} />
              </div>
            <p className="admin-sub">Aturan main perpustakaan.</p>
            <form
              className="admin-form"
              onSubmit={(e) => {
                e.preventDefault();
                writeJson(SETTINGS_KEY, settings);
                logActivity(user.name, 'Mengubah pengaturan perpustakaan');
                onToast('Pengaturan disimpan ⚙');
              }}
            >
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
                <input
                  placeholder="Mis. Libur semester 25 Des–1 Jan"
                  value={settings.announcement}
                  onChange={(e) => setSettings({ ...settings, announcement: e.target.value })}
                />
              </label>
              <label className="admin-check">
                <input
                  type="checkbox"
                  checked={settings.maintenance}
                  onChange={(e) => setSettings({ ...settings, maintenance: e.target.checked })}
                />
                Mode pemeliharaan (tutup situs publik sementara)
              </label>
              <label>Jam buka
                <input value={settings.openHours}
                  onChange={(e) => setSettings({ ...settings, openHours: e.target.value })} />
              </label>
              <button type="submit" className="btn btn-primary">Simpan Pengaturan</button>
            </form>
            <h2>Backup & Pulihkan Data</h2>
            <p className="admin-sub">Unduh semua data perpustakaan jadi satu file, atau pulihkan dari file backup.</p>
            <div className="admin-user-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const data = {};
                  Object.keys(localStorage)
                    .filter((k) => k.startsWith('perpuskita-'))
                    .forEach((k) => { data[k] = localStorage.getItem(k); });
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
                  );
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `backup-perpuskita-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  logActivity(user.name, 'Mengunduh backup data');
                  onToast('Backup data diunduh ↓');
                }}
              >
                ↓ Unduh Backup
              </button>
              <label className="btn btn-ghost">
                ↑ Pulihkan dari Backup
                <input
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      try {
                        const data = JSON.parse(reader.result);
                        Object.entries(data).forEach(([k, v]) => {
                          if (k.startsWith('perpuskita-')) localStorage.setItem(k, v);
                        });
                        onToast('Data dipulihkan. Memuat ulang…');
                        setTimeout(() => window.location.reload(), 800);
                      } catch {
                        onToast('File backup tidak valid ✕');
                      }
                    };
                    reader.readAsText(file);
                  }}
                />
              </label>
            </div>
          </>
        )}

        {section === 'activity' && (
          <>
            <h1>Catatan Aktivitas</h1>
            <p className="admin-sub">Siapa melakukan apa, dan kapan.</p>
            {activity.length === 0 ? (
              <p className="admin-sub">Belum ada aktivitas tercatat.</p>
            ) : (
              <ul className="admin-list">
                {activity
                  .filter((a) => match(`${a.actor} ${a.action}`))
                  .map((a) => (
                    <li key={a.id}>
                      <span>◷ {a.actor} — {a.action}</span>
                      <small>{new Date(a.at).toLocaleString('id-ID')}</small>
                    </li>
                  ))}
              </ul>
            )}
          </>
        )}

        {section === 'profile' && (
          <>
            <h1>Profil Admin</h1>
            <p className="admin-sub">Foto, nama, dan kata sandi admin.</p>
            <section className="admin-profile-card">
              {user.photo ? (
                <img loading="lazy" className="admin-profile-photo" src={user.photo} alt="Foto profil admin" />
              ) : (
                <span className="admin-profile-photo admin-avatar-fallback">🛡️</span>
              )}
              <label className="btn btn-primary">
                Ganti Foto Profil
                <input type="file" accept="image/*" hidden onChange={onPhoto} />
              </label>
              <label className="admin-field">Nama admin
                <input value={profileName} onChange={(e) => setProfileName(e.target.value)} />
              </label>
              <p className="admin-sub">{user.email} · peran ADMIN</p>
              <button type="button" className="btn btn-primary"
                onClick={() => {
                  updateProfile({ name: profileName.trim() || user.name });
                  onToast('Profil admin disimpan ✓');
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
              <button type="button" className="btn btn-ghost"
                onClick={() => {
                  if (passwords.old !== user.password) {
                    onToast('Kata sandi lama salah ✕');
                    return;
                  }
                  if (passwords.next.length < 6) {
                    onToast('Kata sandi baru minimal 6 karakter');
                    return;
                  }
                  updateProfile({ password: passwords.next });
                  setPasswords({ old: '', next: '' });
                  logActivity(user.name, 'Mengganti kata sandi admin');
                  onToast('Kata sandi admin diganti 🔐');
                }}>
                Ganti Kata Sandi
              </button>
              <hr className="admin-divider" />
              <h2 className="admin-login-history-title">Riwayat Login Terakhir</h2>
              {loginHistory.length === 0 ? (
                <p className="admin-sub">Belum ada riwayat.</p>
              ) : (
                <ul className="admin-login-history">
                  {loginHistory.slice(0, 5).map((h, i) => (
                    <li key={i}>
                      {h.name} ({h.role}) · {new Date(h.at).toLocaleString('id-ID')}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
