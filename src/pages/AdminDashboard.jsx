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
  const [catPage, setCatPage] = useState(0); const [modPage, setModPage] = useState(0);
  const [actionModal, setActionModal] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [newAccount, setNewAccount] = useState(null);
  const [deletedCategory, setDeletedCategory] = useState(null);
  const [overrides, setOverrides] = useState(() => readJson('perpuskita-catalog-overrides', {}));
  useEffect(() => {
    import('../services/api.js').then(({ fetchBooksBySubject }) =>
      Promise.all(['programming','science','history','fiction','business','art'].map((c) => fetchBooksBySubject(c).catch(() => [])))
        .then((all) => setCatalog(all.flat())));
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
        const { data: dbOrders } = await supabase.from('orders').select('*').order('created_at', { ascending: false });
        if (dbOrders?.length) setOrders((local) => {
          const seen = new Set(local.map((o) => o.id));
          return [...dbOrders.filter((d) => !seen.has(d.id)).map((d) => ({ id: d.id, buyer: d.buyer, email: d.email, books: d.books || [], total: d.total, status: d.status, at: d.created_at })), ...local];
        });
        const { data: dbBooks } = await supabase.from('books').select('*').order('created_at', { ascending: false });
        if (dbBooks?.length) setBooks((local) => {
          const seen = new Set(local.map((b) => b.id));
          return [...dbBooks.filter((d) => !seen.has(d.id)).map((d) => ({ id: d.id, title: d.title, authors: [d.author], category: d.category, shelf: d.shelf, price: d.price, free: !d.price, status: d.status, owner: d.owner, cover: d.cover_url })), ...local];
        });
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
  const rawNotifications = [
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
    ['Pendapatan', formatRupiah(revenue)],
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
  const saveUsers = (next, text) => { save('perpuskita-users', setUsers, next, text); import('../services/supabase.js').then(async ({supabase})=>{ if(!supabase) return; for(const u of next){ if(u.email) await supabase.from('profiles').update({name:u.name,role:u.role}).eq('email',u.email); } }).catch(()=>{}); };
  const saveBooks = (next, text) => save('perpuskita-custom-books', setBooks, next, text);
  const saveOrders = (next, text) => save(ORDERS_KEY, setOrders, next, text);
  const updateProposalDb = (p, status) => { import('../services/supabase.js').then(async ({ supabase }) => { if (!supabase) return; await supabase.from('proposals').update({ status }).eq('title', p.judul); }).catch(() => {}); };
  const uploadCatalogFile = async (b, f, kind) => { saveOverride(b.id, kind==='cover' ? { coverName: f.name } : { fileName: f.name }); try { const { supabase } = await import('../services/supabase.js'); if (!supabase) return; const path = `${kind}/${b.id}-${Date.now()}-${f.name}`; const { error } = await supabase.storage.from('perpuskita-files').upload(path, f, { upsert: true }); if (error) { onToast('File belum ke storage: bucket belum dibuat'); return; } const { data } = supabase.storage.from('perpuskita-files').getPublicUrl(path); saveOverride(b.id, kind==='cover' ? { coverUrl: data.publicUrl } : { fileUrl: data.publicUrl }); onToast('File tersimpan di storage'); } catch { onToast('Upload storage gagal, nama file tercatat lokal'); } };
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
  const shownBooks = books.filter((b,i,a)=>a.findIndex((x)=>x.title===b.title && (x.owner||'')===(b.owner||''))===i).filter((b) => match(`${b.title} ${b.authors?.join(' ')}`));
  const shownUsers = users.filter((u) => match(`${u.name} ${u.email}`));
  const shownOrders = orders.filter((o) => match(`${o.buyer} ${o.email} ${o.status}`));
  const shownLoans = loans.filter((l) => match((l.books || []).map((b) => b.title).join(' ') || l.title || ''));

  const notifications = showNotif ? [] : rawNotifications;
  const MENU = [
    ['overview', 'Ringkasan'],
    ['loans', `Daftar Pinjam Buku`],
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
          onClick={() => setSection('notifications')}
        >
          Notifikasi{notifications.length ? ` (${notifications.length})` : ''}
        </button>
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

      <main className="admin-main">{section==='notifications'&&<h1>Notifikasi</h1>}
        {section !== 'overview' && section !== 'profile' && section !== 'settings' && (
          <input
            className="admin-search"
            placeholder="⌕ Cari di daftar ini…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        {section === 'notifications' && (<section><button type="button" className="btn btn-ghost" style={{margin:'0 0 1rem'}} onClick={async()=>{setShowNotif(true); const {supabase}=await import('../services/supabase.js'); if(supabase) await supabase.from('notifications').delete().eq('user_id',user.id);}}>Hapus Semua Pesan</button><table className="admin-table notifications-table" style={{tableLayout:'fixed',width:'100%'}}><thead><tr><th>Pesan</th><th>Tanggal</th><th>Status</th><th>Timer</th></tr></thead><tbody>{notifications.length===0?<tr><td>Tidak ada notifikasi baru.</td><td>-</td><td>-</td><td>-</td></tr>:notifications.map((n,i)=><tr key={i}><td style={{textAlign:'left',verticalAlign:'middle'}}>{n}</td><td style={{textAlign:'center',verticalAlign:'middle'}}>{new Date().toLocaleDateString('id-ID')}</td><td style={{textAlign:'center',verticalAlign:'middle'}}>Baru</td><td style={{textAlign:'center',verticalAlign:'middle'}}>{new Date().toLocaleTimeString('id-ID')}</td></tr>)}</tbody></table></section>)}
        {section === 'overview' && (
          <>
            <h1>Ringkasan Perpustakaan</h1>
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
              <div style={{overflowX:'auto'}}><table className="admin-table recent-loans-table" style={{width:'100%',tableLayout:'fixed'}}><colgroup><col style={{width:'48px'}} /><col style={{width:'40%'}} /><col style={{width:'20%'}} /><col style={{width:'20%'}} /><col /> /></colgroup><thead><tr><th>No</th><th>Judul Buku</th><th>Peminjam</th><th>Tanggal Kembali</th><th>Status</th></tr></thead><tbody>{loans.slice(-5).reverse().map((l,i)=>(<tr key={i}><td style={{textAlign:'center'}}>{i+1}</td><td>{(l.books||[]).map((b)=>b.title).join(', ')||l.title||'-'}</td><td style={{textAlign:'center'}}>{l.nama||l.name||'-'}</td><td>{l.tanggalKembali?new Date(l.tanggalKembali).toLocaleDateString('id-ID'):'-'}</td><td>{l.returned?'Sudah kembali':'Sedang dipinjam'}</td></tr>))}</tbody></table></div>
            )}
          </>
        )}


        {section === 'loans' && (
          <>
            <h1>Daftar Pinjam Buku</h1>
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
              <><div style={{overflowX:'auto'}}><table className="admin-table admin-loans-table" style={{width:'100%'}}><thead><tr><th>No</th><th>Judul Buku</th><th>Peminjam</th><th>Tenggat</th><th>Status</th><th>Aksi</th></tr></thead></table></div><p className="admin-sub">Belum ada pinjaman aktif.</p></>
            ) : (
              <div style={{overflowX:'auto'}}><table className="admin-table admin-loans-table" style={{width:'100%',tableLayout:'fixed'}}><colgroup><col style={{width:'48px'}} /><col style={{width:'34%'}} /><col style={{width:'18%'}} /><col style={{width:'16%'}} /><col style={{width:'14%'}} /><col /></colgroup><thead><tr><th>No</th><th>Judul Buku</th><th>Peminjam</th><th>Tenggat</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{shownLoans.map((l,i)=>{const fine=loanFine(l);return (<tr key={l.id}><td style={{textAlign:'center'}}>{i+1}</td><td style={{textAlign:'center'}}>{(l.books||[]).map((b)=>b.title).join(', ')||l.title}{fine>0?` · denda ${formatRupiah(fine)}`:''}</td><td style={{textAlign:'center'}}>{l.nama||l.name||'-'}</td><td style={{textAlign:'center'}}>{l.dueDate?new Date(l.dueDate).toLocaleDateString('id-ID'):'-'}</td><td style={{textAlign:'center'}}>{l.returned?'Sudah kembali':'Sedang dipinjam'}</td><td>{!l.returned && (<span className="admin-user-actions" style={{justifyContent:'center'}}><button type="button" className="btn btn-ghost" onClick={()=>{extendLoan(l.id);onToast('Pinjaman diperpanjang 7 hari');}}>Perpanjang</button><button type="button" className="btn btn-primary" onClick={()=>{returnLoan(l.id);logActivity(user.name,`Menandai kembali ${l.title}`);onToast('Buku ditandai sudah kembali');}}>Sudah Kembali</button></span>)}</td></tr>);})}</tbody></table></div>
            )}
          </>
        )}

        {section === 'books' && (
          <>
            <h1>Kelola Buku</h1>
            {!bookForm && (
              <button
                type="button"
                className="btn btn-primary admin-add-btn"
                onClick={() => setBookForm({ title: '', author: '', category: 'Koleksi Umum', free: true, price: 50000, cover: null })}
              >
                + Tambah Buku Baru
              </button>
            )}
            <div className="admin-user-actions" style={{ marginBottom: '0.6rem' }}>
              <button type="button" className="btn btn-ghost" disabled={catPage===0} onClick={() => setCatPage(catPage-1)}>← Sebelumnya</button>
              <span>Halaman {catPage+1} dari {Math.max(1, Math.ceil(catalog.length/10))}</span>
              <button type="button" className="btn btn-ghost" disabled={(catPage+1)*10>=catalog.length} onClick={() => setCatPage(catPage+1)}>Berikutnya →</button>
            </div>
            <h2>Produk</h2>
            <div style={{ overflowX: 'auto' }}>
            <table className="admin-table">
              <thead><tr><th>No</th><th>Judul Buku</th><th>Penulis</th><th>Rak</th><th>Sampul</th><th>Aksi</th></tr></thead>
              <tbody>
              {catalog.filter((b) => !(overrides[b.id]||{}).deleted).filter((b) => match(`${b.title} ${(b.authors||[]).join(' ')}`)).slice(catPage*10, catPage*10+10).map((b, i) => {
                const ov = overrides[b.id] || {};
                return (
                  <tr key={b.id}>
                    <td>{catPage*10 + i + 1}</td>
                    <td>{ov.title || b.title}<small> · {ov.hidden ? 'DRAFT' : 'TERPOSTING'}{ov.price != null ? ` · ${formatRupiah(ov.price)}` : ''}{ov.discount ? ` · -${ov.discount}%` : ''}</small></td>
                    <td>{(b.authors||[]).join(', ') || '-'}</td>
                    <td><select aria-label="Pindah Rak" value={ov.shelf || b.category || 'Koleksi Umum'} onChange={(e) => saveOverride(b.id, { shelf: e.target.value })}>{['Pemrograman','Sains','Sejarah','Fiksi','Sastra','Koleksi Umum'].map((r) => <option key={r} value={r}>{r}</option>)}</select></td>
                    <td style={{textAlign:'center',verticalAlign:'middle'}}>{b.coverId ? <img style={{display:'block',margin:'0 auto',borderRadius:'4px'}} loading="lazy" width="36" src={`https://covers.openlibrary.org/b/id/${b.coverId}-S.jpg`} alt="" /> : '-'}</td>
                    <td>
                      <span className="admin-user-actions">
                        <button type="button" className="btn btn-ghost" title="Atur Harga" aria-label="Atur Harga" onClick={() => setActionModal({ type:'price', book:b, value:String(ov.price ?? 50000) })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.1 0 1.3-1.3 2.2-3 2.2-1.3 0-2.4-.5-3-1.5"/></svg></button>
                        <button type="button" className="btn btn-ghost" title="Pasang Diskon" aria-label="Pasang Diskon" onClick={() => setActionModal({ type:'discount', book:b, value:String(ov.discount || 0) })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 12l-8 8-9-9V4h7l10 8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg></button>
                        <label className="btn btn-ghost" title="Upload File Buku (PDF/lainnya)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/></svg><input type="file" hidden accept=".pdf,.epub,.mobi,.txt" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCatalogFile(b, f, 'file'); }} /></label>
                        <label className="btn btn-ghost" title="Upload Sampul"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg><input type="file" hidden accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCatalogFile(b, f, 'cover'); }} /></label>
                        {ov.hidden
                          ? <button type="button" className="btn btn-primary" title="Posting" aria-label="Posting" onClick={() => saveOverride(b.id, { hidden: false })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>
                          : <button type="button" className="btn btn-ghost" title="Draft" aria-label="Draft" onClick={() => saveOverride(b.id, { hidden: true })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/></svg></button>}
                        <button type="button" className="btn btn-ghost" title="Edit Judul" aria-label="Edit" onClick={() => setActionModal({ type:'title', book:b, value:ov.title || b.title })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3l4 4L8 20l-5 1 1-5z"/></svg></button>
                        <button type="button" className="btn btn-ghost" title="Hapus Buku" aria-label="Hapus" onClick={() => setActionModal({ type:'delete', book:b, value:'' })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg></button>
                      </span>
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
            </div>
            {bookForm && (<div className="modal-backdrop"><form className="admin-form modal-card" onSubmit={submitBook}><h2>Tambah Buku Baru</h2>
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
                    <option value="gratis">Gratis dibaca</option>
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
                    Posting ke Publik
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setBookForm(null)}>
                    Batal
                  </button>
                </div>
              </form></div>
            )}
            {shownBooks.length > 0 && (<><h2>Upload & Moderasi Buku</h2><div className="admin-user-actions" style={{marginBottom:'0.6rem'}}><button type="button" className="btn btn-ghost" disabled={modPage===0} onClick={()=>setModPage(modPage-1)}>← Sebelumnya</button><span>Halaman {modPage+1} dari {Math.max(1,Math.ceil(shownBooks.length/10))}</span><button type="button" className="btn btn-ghost" disabled={(modPage+1)*10>=shownBooks.length} onClick={()=>setModPage(modPage+1)}>Berikutnya →</button></div>
              <table className="admin-table moderation-table"><thead><tr><th>No</th><th>Judul Buku</th><th>Penulis</th><th>Rak</th><th>Sampul</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
                {shownBooks.slice(modPage*10,modPage*10+10).map((b, idx) => (
                  <tr key={b.id}><td style={{textAlign:'center'}}>{modPage*10+idx+1}</td><td>
                      {b.cover && <img loading="lazy" className="admin-user-photo" src={b.cover} alt="" />}{' '}
                      {b.title}
                    </td><td>{b.authors?.join(', ') || '-'}</td><td>
                          <select aria-label="Pilih rak tujuan"
                            value={b.shelf || b.category || 'Koleksi Umum'}
                            onChange={(e) => saveBooks(
                              books.map((x) => x.id === b.id
                                ? { ...x, shelf: e.target.value, category: e.target.value } : x),
                              `Memilih rak ${e.target.value} untuk “${b.title}”`)}>
                            {['Koleksi Baru','Pemrograman','Sains','Sejarah','Fiksi','Koleksi Umum','Sastra']
                              .map((r) => <option key={r} value={r}>{r}</option>)}
                          </select></td><td style={{textAlign:'center'}}>{(b.cover||b.coverData)?<img loading="lazy" width="36" style={{display:'block',margin:'0 auto',borderRadius:'4px'}} src={b.cover||b.coverData} alt=""/>:'-'}</td><td style={{textAlign:'center'}}>{b.free?'Gratis':formatRupiah(b.proposedPrice||b.price||0)}</td><td style={{textAlign:'center'}}>{(b.status||'posted').toUpperCase()}</td><td><span className="admin-user-actions">
                      {true && (
                        <>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => {
                              saveBooks(books.map((x) => x.id === b.id ? { ...x, status: 'proses' } : x),
                                `Memproses upload “${b.title}”`);
                              onToast(`“${b.title}” ditandai sedang diproses — user dapat notifikasi ◷`);
                            }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>
                          </button>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => setActionModal({ type:'modprice', book:b, value:String(b.proposedPrice || b.price || 0) })}>
                            <span style={{fontWeight:800}}>Rp</span>
                          </button>
                          <button type="button" className="btn btn-primary"
                            onClick={() => {
                              saveBooks(books.map((x) => x.id === b.id ? { ...x, status: 'posted' } : x),
                                `Menyetujui & memposting “${b.title}”`);
                              onToast(`“${b.title}” disetujui dan terposting ke publik ↑`);
                            }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 12l5 5L20 6"/></svg>
                          </button>
                          <button type="button" className="btn btn-ghost"
                            onClick={() => {
                              saveBooks(books.map((x) => x.id === b.id ? { ...x, status: 'ditolak' } : x),
                                `Menolak upload “${b.title}”`);
                              onToast(`“${b.title}” ditolak — user dapat notifikasi`);
                            }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 5l14 14M19 5L5 19"/></svg>
                          </button>
                        </>
                      )}
                      <button type="button" className="btn btn-ghost" title="Hapus" aria-label="Hapus"
                        onClick={() => {
                          saveBooks(books.filter((x) => x.id !== b.id), `Menghapus buku “${b.title}”`);
                          onToast(`Buku “${b.title}” dihapus`);
                        }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg>
                      </button>
                    </span></td></tr>
                ))}
              </tbody></table></>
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
            {proposals.length === 0 ? (
              <p className="admin-sub">Belum ada usulan masuk.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
              <table className="admin-table">
                <thead><tr><th>No</th><th>Judul</th><th>Penulis</th><th>Pengusul</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                {proposals.filter((p) => match(`${p.judul} ${p.penulis} ${p.namaPengusul}`)).map((p, i) => (
                  <tr key={`${p.id}-${p.at}`}>
                    <td>{i + 1}</td><td>{p.judul}</td><td>{p.penulis}</td><td>{p.namaPengusul}</td><td>{p.alasan || p.reason || '-'}</td><td>{(p.status || 'menunggu').toUpperCase()}</td>
                    <td><span className="admin-user-actions"><button type="button" className="btn btn-ghost" title="Proses" aria-label="Proses" onClick={() => { saveProposals(proposals.map((x) => (x.id === p.id && x.at === p.at ? { ...x, status: 'proses' } : x)), `Memproses usulan ${p.judul}`); updateProposalDb(p,'proses'); onToast('Usulan diproses'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg></button>
                      {(['menunggu','proses'].includes(p.status) || !p.status) && (<>
                        <button type="button" className="btn btn-primary" title="Setujui" aria-label="Setujui" onClick={() => { saveProposals(proposals.map((x) => (x.id === p.id && x.at === p.at ? { ...x, status: 'disetujui' } : x)), `Menyetujui usulan ${p.judul}`); updateProposalDb(p,'disetujui'); onToast('Usulan disetujui'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 12l5 5L20 6"/></svg></button>
                        <button type="button" className="btn btn-ghost" title="Tolak" aria-label="Tolak" onClick={() => { saveProposals(proposals.map((x) => (x.id === p.id && x.at === p.at ? { ...x, status: 'ditolak' } : x)), `Menolak usulan ${p.judul}`); updateProposalDb(p,'ditolak'); onToast('Usulan ditolak'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 5l14 14M19 5L5 19"/></svg></button>
                      </>)}
                      <button type="button" className="btn btn-ghost" title="Hapus" aria-label="Hapus" onClick={() => { saveProposals(proposals.filter((x) => !(x.id === p.id && x.at === p.at)), `Menghapus usulan ${p.judul}`); onToast('Usulan dihapus'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg></button>
                    </span></td>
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
            <button type="button" className="btn btn-ghost admin-add-btn"
              onClick={() => exportCsv('pengguna.csv', [
                ['Nama', 'Email', 'Peran'],
                ...users.map((u) => [u.name, u.email, u.role]),
              ])}>
              ↓ Ekspor CSV
            </button>
            <button type="button" className="btn btn-primary admin-add-btn" onClick={() => setNewAccount({ name:'', email:'', password:'', role:'user' })}>+ Generate Akun</button>
            <div style={{ overflowX: 'auto' }}>
            <table className="admin-table users-table">
              <thead><tr><th style={{width:'130px'}}>No. Anggota</th><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
              {shownUsers.map((u, i) => (
                <tr key={u.id}>
                  <td style={{width:'130px'}}>{'PK-' + Math.abs([...String(u.email||u.id||'')].reduce((a,c)=>((a<<5)-a+c.charCodeAt(0))|0,0)).toString().padStart(8,'0').slice(0,8)}</td>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role.toUpperCase()}</td>
                  <td>{u.blocked ? 'DIBLOKIR' : 'AKTIF'}</td>
                  <td>
                    {u.id !== user.id && (
                      <span className="admin-user-actions">
                        <button type="button" className="btn btn-ghost" title="Edit Data Pengguna" aria-label="Edit Data Pengguna" onClick={() => setEditUser({ ...u, password: '' })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3l4 4L8 20l-5 1 1-5z"/></svg></button><button type="button" className="btn btn-ghost" onClick={() => { saveUsers(users.map((x) => (x.id === u.id ? { ...x, role: x.role === 'admin' ? 'user' : 'admin' } : x)), `Mengubah peran ${u.name}`); onToast(`Peran ${u.name} diubah`); }} title={u.role === 'admin' ? 'Jadikan User' : 'Jadikan Admin'} aria-label="Ubah Peran"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/></svg></button>
                        <button type="button" className="btn btn-ghost" onClick={() => { saveUsers(users.map((x) => (x.id === u.id ? { ...x, blocked: !x.blocked } : x)), `${u.blocked ? 'Membuka blokir' : 'Memblokir'} ${u.name}`); onToast(u.blocked ? `Blokir ${u.name} dibuka` : `${u.name} diblokir`); }} title={u.blocked ? 'Buka Blokir' : 'Blokir'} aria-label="Blokir"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg></button>
                        <button type="button" className="btn btn-ghost" aria-label="Hapus" title="Hapus" onClick={() => { saveUsers(users.filter((x) => x.id !== u.id), `Menghapus akun ${u.name}`); onToast(`Akun ${u.name} dihapus`); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg></button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
            </div>
          </>
        )}

        {section === 'categories' && (
          <>
            <h1>Kategori Buku</h1>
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
            <div style={{ overflowX: 'auto' }}>
            <table className="admin-table category-table">
              <thead><tr><th style={{ width: 36 }}>No</th><th>Kategori</th><th>Blok</th><th>Jumlah Buku</th><th>Aksi</th></tr></thead>
              <tbody>
              {categories.filter((c) => match(c)).map((c, i) => (
                <tr key={c}><td>{i + 1}</td><td>{c}</td><td>{{Pemrograman:'Blok A',Sains:'Blok B',Sejarah:'Blok C',Fiksi:'Blok D',Sastra:'Blok Belakang', 'Koleksi Umum':'Blok Belakang'}[c] || 'Blok Umum'}</td><td>{books.filter((b) => (b.category || b.shelf) === c).length + ({Pemrograman:24,Sains:24,Sejarah:24,Fiksi:24}[c] || 0)} buku</td>
                <td><span className="admin-user-actions"><button type="button" className="btn btn-ghost" title="Batalkan Hapus" aria-label="Batalkan Hapus" onClick={() => { if (!deletedCategory) { onToast('Tidak ada kategori yang dihapus'); return; } const next=[...categories, deletedCategory]; setCategories(next); writeJson(CATEGORIES_KEY, next); onToast(`Kategori ${deletedCategory} dikembalikan`); setDeletedCategory(null); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button type="button" className="btn btn-ghost" title="Edit Nama" aria-label="Edit" onClick={() => { const v = window.prompt('Nama kategori baru:', c); if (v && v.trim() && !categories.includes(v.trim())) { const next = categories.map((x) => (x === c ? v.trim() : x)); setCategories(next); writeJson(CATEGORIES_KEY, next); onToast('Kategori diubah'); } }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3l4 4L8 20l-5 1 1-5z"/></svg></button><button type="button" className="btn btn-ghost" title="Hapus" aria-label="Hapus" onClick={() => { setDeletedCategory(c); const next = categories.filter((x) => x !== c); setCategories(next); writeJson(CATEGORIES_KEY, next); logActivity(user.name, `Menghapus kategori ${c}`); onToast('Kategori dihapus'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg></button></span></td></tr>
              ))}
              </tbody>
            </table>
            </div>
          </>
        )}

        {section === 'stats' && (
          <>
            <h1>Statistik Perpustakaan</h1>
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
          <div className="settings-layout">
            <h1>Pengaturan Perpustakaan</h1>
              <div className="settings-cards"><div className="admin-card"><h3>Kupon Promo</h3>
              <p className="admin-sub">{getCoupons().map((c)=>`${c.code} (${c.percent}%)`).join(', ')||'Belum ada kupon.'}</p>
              <button type="button" className="btn btn-ghost" onClick={() => { const code=window.prompt('Kode kupon:'); if(!code) return; const percent=Number(window.prompt('Diskon persen 1-90:','10'))||0; if(percent<1||percent>90){onToast('Diskon 1-90%');return;} saveCoupons([...getCoupons(),{code:code.trim().toUpperCase(),percent}]); onToast('Kupon dibuat'); }}>Buat Kupon</button>
              </div><div className="admin-card"><h3>Impor Katalog CSV</h3><p className="admin-sub">Judul,Penulis,Kategori,Harga per baris</p>
              <input type="file" accept=".csv" onChange={(e)=>{const f=e.target.files?.[0]; if(!f) return; f.text().then((t)=>{const rows=t.split('\n').map((r)=>r.trim()).filter(Boolean); const imp=rows.map((r,i)=>{const [title,author,category,price]=r.split(',').map((x)=>(x||'').trim()); return {id:`csv-${Date.now()}-${i}`,title,author,category:category||'Koleksi Umum',shelf:category||'Koleksi Umum',free:!(Number(price)>0),price:Number(price)||0,status:'posted',owner:'admin'};}).filter((b)=>b.title); saveBooks([...imp,...books],'Impor CSV'); onToast(`${imp.length} buku terimpor`);});}} />
              </div></div>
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
          </div>
        )}

        {section === 'activity' && (
          <>
            <h1>Catatan Aktivitas</h1>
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
            </section>
          </>
        )}
      {newAccount && (<div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal-card"><h2>Generate Akun Baru</h2><label>Nama<input value={newAccount.name} onChange={(e)=>setNewAccount({...newAccount,name:e.target.value})} /></label><label>Email<input value={newAccount.email} onChange={(e)=>setNewAccount({...newAccount,email:e.target.value})} /></label><label>Kata Sandi<span style={{position:'relative',display:'block'}}><input type={showEditPassword ? 'text' : 'password'} value={newAccount.password} onChange={(e)=>setNewAccount({...newAccount,password:e.target.value})} placeholder="Minimal 8 karakter" /><button type="button" aria-label="Lihat Kata Sandi" title="Lihat Kata Sandi" onClick={()=>setShowEditPassword(!showEditPassword)} style={{position:'absolute',right:'8px',top:'50%',transform:'translateY(-50%)',background:'none',border:'none',color:'#d9b45b',cursor:'pointer'}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label><label>Peran<select value={newAccount.role} onChange={(e)=>setNewAccount({...newAccount,role:e.target.value})}><option value="user">User</option><option value="admin">Admin</option></select></label><div className="admin-user-actions"><button type="button" className="btn btn-ghost" onClick={()=>setNewAccount(null)}>Batal</button><button type="button" className="btn btn-primary" onClick={()=>{if(!newAccount.name.trim()||!newAccount.email.includes('@')||newAccount.password.length<8){onToast('Nama, email valid, kata sandi minimal 8 karakter');return;} if(users.some((x)=>x.email.toLowerCase()===newAccount.email.toLowerCase())){onToast('Email sudah terdaftar');return;} saveUsers([{id:`u-${Date.now()}`,name:newAccount.name.trim(),email:newAccount.email.trim(),password:newAccount.password,role:newAccount.role},...users],`Membuat akun ${newAccount.email}`); onToast('Akun dibuat'); setNewAccount(null);}}>Buat Akun</button></div></div></div>)}
        {editUser && (<div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal-card"><h2>Edit Data Pengguna</h2><label>Nama<input value={editUser.name} onChange={(e)=>setEditUser({...editUser,name:e.target.value})} /></label><label>Email<input value={editUser.email} onChange={(e)=>setEditUser({...editUser,email:e.target.value})} /></label><label>Kata Sandi Baru (kosongkan jika tidak diubah)<span style={{position:'relative',display:'block'}}><input type={showEditPassword ? 'text' : 'password'} value={editUser.password || ''} onChange={(e)=>setEditUser({...editUser,password:e.target.value})} placeholder="Minimal 8 karakter" /><button type="button" aria-label="Lihat Kata Sandi" title="Lihat Kata Sandi" onClick={()=>setShowEditPassword(!showEditPassword)} style={{position:'absolute',right:'8px',top:'50%',transform:'translateY(-50%)',background:'none',border:'none',color:'#d9b45b',cursor:'pointer'}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label><label>Peran<select value={editUser.role} onChange={(e)=>setEditUser({...editUser,role:e.target.value})}><option value="user">User</option><option value="admin">Admin</option></select></label><div className="admin-user-actions"><button type="button" className="btn btn-ghost" onClick={()=>setEditUser(null)}>Batal</button><button type="button" className="btn btn-primary" onClick={()=>{saveUsers(users.map((x)=>(x.id===editUser.id?{...x,name:editUser.name,email:editUser.email,role:editUser.role,...(editUser.password?{password:editUser.password}:{})}:x)),`Mengedit data ${editUser.name}`); onToast('Data pengguna disimpan'); setEditUser(null);}}>Simpan</button></div></div></div>)}
        {detailUsulan && (<div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal-card"><h2>Detail Usulan</h2><p><b>{detailUsulan.judul}</b></p><p>Penulis: {detailUsulan.penulis}</p><p>Pengusul: {detailUsulan.namaPengusul}</p><p>Alasan: {detailUsulan.alasan || detailUsulan.reason || '-'}</p><p>Status: {(detailUsulan.status||'menunggu').toUpperCase()}</p><button type="button" className="btn btn-primary" onClick={()=>setDetailUsulan(null)}>Tutup</button></div></div>)}
        {actionModal && (<div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal-card"><h2>{actionModal.type==='price'||actionModal.type==='modprice'?'Atur Harga':actionModal.type==='discount'?'Pasang Diskon':actionModal.type==='title'?'Edit Judul':'Hapus Buku'}</h2><p>{actionModal.book.title}</p>{actionModal.type!=='delete' ? <input autoFocus value={actionModal.value} onChange={(e)=>setActionModal({...actionModal,value:e.target.value})} /> : <p>Buku ini dihapus dari daftar admin dan Produk. Draft berbeda: draft hanya disembunyikan sementara.</p>}<div className="admin-user-actions"><button type="button" className="btn btn-ghost" onClick={()=>setActionModal(null)}>Batal</button><button type="button" className="btn btn-primary" onClick={()=>{const v=actionModal.value; if(actionModal.type==='modprice'){const final=Math.max(0,Number(v)||0); saveBooks(books.map((x)=>x.id===actionModal.book.id?{...x,price:final,free:final===0}:x),`Mengatur harga ${actionModal.book.title}`); onToast(`Harga diatur ${formatRupiah(final)}, pengguna menerima notifikasi`); logActivity(user.name,`Harga ${actionModal.book.title} diubah jadi ${formatRupiah(final)}`);} if(actionModal.type==='price') saveOverride(actionModal.book.id,{price:Math.max(0,Number(v)||0)}); if(actionModal.type==='discount') saveOverride(actionModal.book.id,{discount:Math.min(90,Math.max(0,Number(v)||0))}); if(actionModal.type==='title'&&v.trim()) saveOverride(actionModal.book.id,{title:v.trim()}); if(actionModal.type==='delete') saveOverride(actionModal.book.id,{deleted:true,hidden:true}); setActionModal(null);}}>{actionModal.type==='delete'?'Hapus':'Simpan'}</button></div></div></div>)}
      </main>
    </div>
  );
}
