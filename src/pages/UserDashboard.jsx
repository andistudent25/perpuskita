// ============================================================
// pages/UserDashboard.jsx — dashboard user lengkap, gaya desain
// sama dengan dashboard admin (sidebar kiri, responsif).
// Isi: ringkasan, daftar pinjam, usulan buku + statusnya,
// buku saya (e-book terbeli), pesanan saya, upload buku,
// favorit, notifikasi, profil + kartu anggota QR, pengaturan.
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import AppDialog from '../components/AppDialog.jsx';
import { useBorrow, formatRupiah, loanFine } from '../context/BorrowContext.jsx';
import {
  readJson, writeJson, logActivity, getCategories,
  ORDERS_KEY, PROPOSALS_KEY,
} from '../services/store.js';
import BorrowPage from './BorrowPage.jsx';
import { coverUrl } from '../services/api.js';
import ProposalPage from './ProposalPage.jsx';
import CartPage from './CartPage.jsx';
import Book3D from '../components/Book3D.jsx';

const FAVORITES_KEY = 'perpuskita-favorites';
const favoritesKeyFor = (userId) => `${FAVORITES_KEY}:${userId || 'guest'}`;

export default function UserDashboard({ onNavigate, onToast, theme, onToggleTheme }) {
  const { user, logout, updateProfile, changePassword } = useAuth();
  const { loans, cart } = useBorrow();
  const [section, setSection] = useState(() => localStorage.getItem('perpuskita-dashboard-section') || 'overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showNotif, setShowNotif] = useState(false);
  useEffect(() => { const target = localStorage.getItem('perpuskita-dashboard-section'); if (target) { localStorage.removeItem('perpuskita-dashboard-section'); setSection(target); } });
  const [profileName, setProfileName] = useState(user?.name || '');
  const [passwords, setPasswords] = useState({ old: '', next: '' });
  const [uploadForm, setUploadForm] = useState({
    title: '', author: '', category: 'Koleksi Umum', free: true, price: 50000,
  });
  const [readingBook, setReadingBook] = useState(null);
  const [favorites, setFavorites] = useState(() => readJson(favoritesKeyFor(user?.id), []));
  useEffect(() => { setFavorites(readJson(favoritesKeyFor(user?.id), [])); }, [user?.id]);

  const [dbOrders, setDbOrders] = useState([]);
  useEffect(() => { (async () => { try { const { supabase } = await import('../services/supabase.js'); if (!supabase) return; const { data: { user: authUser } } = await supabase.auth.getUser(); if (!authUser) return; const { data } = await supabase.from('orders').select('*').eq('buyer', authUser.id).order('created_at', { ascending: false }); if (data?.length) setDbOrders(data.map((d) => ({ id: d.id, email: user.email, books: d.books || [], total: d.total, status: d.status, at: d.created_at }))); } catch { /* offline */ } })(); }, []);
  const localOrders = readJson(ORDERS_KEY, []).filter((o) => o.email === user.email);
  const orders = [...dbOrders.filter((d) => !localOrders.some((o) => o.id === d.id)), ...localOrders];
  const myProposals = readJson(PROPOSALS_KEY, []).filter(
    (p) => [p.namaPengusul, p.proposer, p.pengusul].includes(user.name) || p.email === user.email,
  );
  const myUploads = readJson('perpuskita-custom-books', [])
    .filter((b) => b.owner === user.email);
  const myBooks = [...orders.flatMap((o) => o.books), ...myUploads];
  const totalFine = loans.reduce((sum, l) => sum + loanFine(l), 0);
  const dueSoon = loans.filter(
    (l) => new Date(l.tanggalKembali) - Date.now() < 2 * 24 * 3600 * 1000,
  );

  const myUploadStatus = readJson('perpuskita-custom-books', [])
    .filter((b) => b.owner === user.email && b.status && b.status !== 'posted');
  const rawNotifications = [
    ...myUploadStatus.map((b) =>
      b.status === 'proses'
        ? `◷ Buku “${b.title}” sedang diproses admin`
        : b.status === 'ditolak'
          ? `✕ Buku “${b.title}” ditolak admin`
          : `Buku “${b.title}” menunggu dicek admin`),
    ...dueSoon.map(
      (l) => `⏰ Pinjaman “${l.books.map((b) => b.title).join(', ')}” tenggat ${new Date(l.tanggalKembali).toLocaleDateString('id-ID')}`,
    ),
    ...myProposals
      .filter((p) => p.status !== 'menunggu')
      .map((p) => `Usulan “${p.judul}” ${p.status}`),
    ...orders
      .filter((o) => o.status === 'selesai')
      .map((o) => `Pesanan #${o.id} selesai, selamat membaca!`),
  ];

  const stats = [
    ['Pinjaman aktif', loans.length],
    ['E-book saya', myBooks.length],
    ['Pesanan saya', orders.length],
    ['Favorit', favorites.length],
    ['Denda berjalan', formatRupiah(totalFine)],
  ];

  function onPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await updateProfile({ photo: reader.result });
        onToast('Foto profil diperbarui 📸');
      } catch (error) { onToast(error.message); }
    };
    reader.readAsDataURL(file);
  }

  function submitUpload(e) {
    e.preventDefault();
    if (!uploadForm.pdfData) { onToast('Upload PDF wajib diisi'); return; }
    const books = readJson('perpuskita-custom-books', []);
    const book = {
      id: `book-${Date.now()}`,
      title: uploadForm.title.trim(),
      authors: [uploadForm.author.trim()],
      category: uploadForm.category,
      shelf: uploadForm.category,
      free: uploadForm.free,
      price: uploadForm.free ? 0 : Number(uploadForm.price) || 0,
      owner: user.email,
      coverData: uploadForm.coverData || '',
      status: 'menunggu', // menunggu admin: proses -> setuju posting
      proposedPrice: uploadForm.free ? 0 : Number(uploadForm.price) || 0,
      pdfName: uploadForm.pdfName || '',
      pdfData: uploadForm.pdfData || '',
    };
    writeJson('perpuskita-custom-books', [book, ...books]);
    logActivity(user.name, `Meng-upload buku “${book.title}”`);
    setUploadForm({ title: '', author: '', category: 'Koleksi Umum', free: true, price: 50000 });
    onToast(`Buku “${book.title}” terkirim ke admin untuk dicek`);
  }

  const notifications = showNotif ? [] : rawNotifications;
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

  const memberNo = 'PK-' + Math.abs([...String(user.email||user.id||'')].reduce((a,c)=>((a<<5)-a+c.charCodeAt(0))|0,0)).toString().padStart(8,'0').slice(0,8);
  const qrData = encodeURIComponent(
    `PerpusKita|anggota|${memberNo}|${user.name}|${user.email}`,
  );

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar user-sidebar ${menuOpen ? 'user-menu-open' : ''}`}>
        <div className="admin-brand"><img src="/logo-perpuskita.svg" alt="Logo PerpusKita" width="30" height="30" /> <span>Perpus<em>Kita</em></span></div>
        <button type="button" className="user-menu-toggle btn btn-ghost" aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>Menu dashboard</button>
        <div className="admin-profile-chip">
          {user.photo ? (
            <img src={user.photo} alt="Foto profil" />
          ) : (
            <span className="admin-avatar-fallback">◉</span>
          )}
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
            <small className="admin-role">ANGGOTA</small>
          </div>
        </div>
        <button
          type="button"
          className="admin-notif-btn"
          onClick={() => setSection('notifications')}
        >
          Notifikasi{notifications.length ? ` (${notifications.length})` : ''}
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
          <button
            type="button"
            onClick={() => {
              logout();
              onToast('Sudah keluar. Sampai jumpa 👋');
              onNavigate('home');
            }}
          >
            ➜ Keluar
          </button>
        </div>
      </aside>

      <main className="admin-main">
        {section === 'notifications' && (<section><h1>Notifikasi</h1><button type="button" className="btn btn-ghost" style={{margin:'0 0 1rem'}} onClick={async()=>{setShowNotif(true); const {supabase}=await import('../services/supabase.js'); if(supabase) await supabase.from('notifications').delete().eq('user_id',user.id);}}>Hapus Semua Pesan</button><table className="admin-table notifications-table" style={{tableLayout:'fixed',width:'100%'}}><thead><tr><th>Pesan</th><th>Tanggal</th><th>Status</th><th>Timer</th></tr></thead><tbody>{notifications.length===0?<tr><td>Tidak ada notifikasi baru.</td><td>-</td><td>-</td><td>-</td></tr>:notifications.map((n,i)=><tr key={i}><td style={{textAlign:'left',verticalAlign:'middle'}}>{n}</td><td style={{textAlign:'center',verticalAlign:'middle'}}>{new Date().toLocaleDateString('id-ID')}</td><td style={{textAlign:'center',verticalAlign:'middle'}}>Baru</td><td style={{textAlign:'center',verticalAlign:'middle'}}>{new Date().toLocaleTimeString('id-ID')}</td></tr>)}</tbody></table></section>)}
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
            <h2>Pinjaman Berjalan</h2>
            {loans.length === 0 ? (
              <p className="admin-sub">Belum ada pinjaman. Jelajahi Produk atau Perpustakaan 3D untuk meminjam.</p>
            ) : (
              <div style={{overflowX:'auto'}}><table className="admin-table overview-loans-table" style={{tableLayout:'fixed'}}><colgroup><col style={{width:'44px'}}/><col/><col style={{width:'150px'}}/><col style={{width:'140px'}}/></colgroup>
                <thead><tr><th>No</th><th>Buku</th><th>Tanggal</th><th>Status</th></tr></thead>
                <tbody>{loans.map((l,i) => { const late = new Date(l.tanggalKembali) < new Date(); return (
                  <tr key={l.id}><td style={{textAlign:'center'}}>{i+1}</td><td>{l.books.map((b) => b.title).join(', ')}</td><td>{new Date(l.tanggalKembali).toLocaleDateString('id-ID')}</td><td>{late ? 'Terlambat' : 'Berjalan'}</td></tr>); })}</tbody>
              </table></div>
            )}
          </>
        )}

        {section === 'loans' && (
          <BorrowPage onNavigate={onNavigate} onToast={onToast} />
        )}

        {section === 'proposal' && (
          <>
            <ProposalPage onToast={onToast} />
            <h2>Usulan Saya</h2>
            {myProposals.length === 0 ? (
              <p className="admin-sub">Belum ada usulan terkirim atas namamu.</p>
            ) : (
              <ul className="admin-list">
                {myProposals.map((p) => (
                  <li key={`${p.id}-${p.at}`}>
                    <span>{p.judul} <small>· {p.penulis}</small></span>
                    <small className="admin-role">{p.status.toUpperCase()}</small>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {section === 'mybooks' && (
          <>
            <h1>Buku Saya</h1>
            {myBooks.length === 0 ? (
              <p className="admin-sub">Belum ada e-book terbeli. Lihat halaman Produk untuk membeli.</p>
            ) : (
              <div style={{overflowX:'auto'}}><table className="admin-table mybooks-table">
                <thead><tr><th style={{textAlign:'center',width:'48px'}}>No</th><th>Judul Buku</th><th>Penulis</th><th>Sampul</th><th>Sumber</th><th>Aksi</th></tr></thead>
                <tbody>{myBooks.map((b,i) => (
                  <tr key={i}><td style={{textAlign:'center'}}>{i+1}</td><td>{b.title}</td><td>{(b.authors||[]).join(', ')||b.author||'-'}</td><td style={{textAlign:'center'}}>{(b.coverData||b.cover||b.coverId)?<img loading="lazy" width="36" style={{display:'block',margin:'0 auto',borderRadius:'4px'}} src={b.coverData||b.cover||`https://covers.openlibrary.org/b/id/${b.coverId}-S.jpg`} alt=""/>:'-'}</td><td>{b.pdfData?'Upload':'Pembelian'}</td>
                  <td style={{textAlign:'center'}}><span className="admin-user-actions" style={{justifyContent:'center',width:'100%'}}>
                    <button type="button" className="btn btn-ghost" title="Baca" aria-label="Baca" onClick={() => setReadingBook(b)}>Baca</button>
                    {b.pdfData && <a className="btn btn-ghost" title="PDF Asli" aria-label="PDF Asli" href={b.pdfData} download={b.pdfName || `${b.title}.pdf`}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16"/></svg></a>}
                  </span></td></tr>
                ))}</tbody></table></div>
            )}
          </>
        )}

        {readingBook && (
          <AppDialog label="Pembaca buku" onClose={() => setReadingBook(null)}>
            <div className="modal-card reader-modal" style={{width:'min(640px,100%)',maxHeight:'85vh',overflowY:'auto'}}>
              <Book3D book={readingBook} description={readingBook.description || readingBook.desc} autoOpen />
              <div className="modal-actions"><button type="button" className="btn btn-primary" onClick={() => setReadingBook(null)}>Tutup</button></div>
            </div>
          </AppDialog>
        )}

        {section === 'orders' && (
          <>
            <h1>Pesanan Saya</h1>
            <CartPage onNavigate={onNavigate} onToast={onToast} />
            {orders.length === 0 ? (
              <p className="admin-sub">Belum ada pesanan.</p>
            ) : (
              <><p style={{textAlign:'right'}}><button type="button" className="btn btn-ghost" onClick={() => { writeJson(ORDERS_KEY, readJson(ORDERS_KEY,[]).filter((x)=>x.email!==user.email)); onToast('Riwayat pesanan dibersihkan'); window.location.reload(); }}>Bersihkan Riwayat</button></p><div style={{overflowX:'auto'}}><table className="admin-table orders-table">
                <thead><tr><th>No</th><th>Judul Buku</th><th>Tanggal</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>{orders.map((o,i) => (
                  <tr key={`${o.id}-${o.at}`}><td style={{textAlign:'center'}}>{i+1}</td><td>#{o.id} · {o.books.map((b) => b.title).join(', ')}</td><td>{new Date(o.at).toLocaleString('id-ID')}</td><td>{formatRupiah(o.total)}</td><td>{o.status.toUpperCase()}</td>
                  <td style={{textAlign:'center'}}><span className="admin-user-actions" style={{justifyContent:'center',width:'100%'}}>{o.status==='menunggu' && <button type="button" className="btn btn-ghost" title="Batalkan Pesanan" aria-label="Batalkan Pesanan" onClick={() => { const all=readJson(ORDERS_KEY,[]).map((x)=>x.id===o.id?{...x,status:'dibatalkan'}:x); writeJson(ORDERS_KEY,all); onToast('Pesanan dibatalkan'); window.location.reload(); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg></button>}</span></td></tr>
                ))}</tbody></table></div></>
            )}
          </>
        )}

        {section === 'upload' && (
          <>
            <h1 style={{textAlign:'center'}}>Jual Karya</h1>
            <form className="admin-form" style={{maxWidth:'560px',margin:'0 auto'}} onSubmit={submitUpload}>
              <label>Judul buku
                <input required value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })} />
              </label>
              <label>Penulis
                <input required value={uploadForm.author}
                  onChange={(e) => setUploadForm({ ...uploadForm, author: e.target.value })} />
              </label>
              <label>Kategori
                <select value={uploadForm.category}
                  onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value })}>
                  {getCategories().map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label>Jenis
                <select value={uploadForm.free ? 'gratis' : 'berbayar'}
                  onChange={(e) => setUploadForm({ ...uploadForm, free: e.target.value === 'gratis' })}>
                  <option value="gratis">○ Gratis dibaca</option>
                  <option value="berbayar">Rp E-book berbayar</option>
                </select>
              </label>
              {!uploadForm.free && (<label>Ajukan harga yang kamu mau (Rp) — admin yang memutuskan final
                <input type="number" min="0" step="1000" value={uploadForm.price}
                  placeholder="Contoh: 75000 (0 = gratis)"
                  onChange={(e) => setUploadForm({ ...uploadForm, price: e.target.value })} />
              </label>)}
              <label>File e-book (PDF)
                <input type="file" accept="application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024) {
                      onToast('PDF harus berformat PDF dan maks 10 MB'); return;
                    }
                    const reader = new FileReader();
                    reader.onload = () =>
                      setUploadForm((f) => ({ ...f, pdfName: file.name, pdfData: reader.result }));
                    reader.readAsDataURL(file);
                  }} />
              </label>
              {uploadForm.pdfName && <p className="admin-sub">PDF: {uploadForm.pdfName}</p>}
              <label>Sampul buku (gambar)
                <input type="file" accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
                      onToast('Sampul harus gambar maks 2 MB'); return;
                    }
                    const reader = new FileReader();
                    reader.onload = () =>
                      setUploadForm((f) => ({ ...f, coverData: reader.result }));
                    reader.readAsDataURL(file);
                  }} />
              </label>
              {uploadForm.coverData && (
                <img src={uploadForm.coverData} alt="Pratinjau sampul"
                  style={{ width: 90, borderRadius: 8 }} />
              )}
              <button type="submit" className="btn btn-primary">Jual Karya</button>
            </form>
          </>
        )}

        {section === 'favorites' && (
          <>
            <h1>Favorit</h1>
            {favorites.length === 0 ? (
              <p className="admin-sub">Belum ada favorit.</p>
            ) : (
              <section className="product-grid">
                {favorites.map((b) => (
                  <article key={b.id} className="product-card">
                    <div className="product-cover">
                      {b.cover || b.coverData ? (
                        <img src={b.cover || b.coverData} alt="" loading="lazy" />
                      ) : b.coverId ? (
                        <img src={coverUrl(b.coverId, 'M')} alt="" loading="lazy" />
                      ) : (
                        <span className="product-cover-empty"></span>
                      )}
                      <span className={`product-badge ${b.free ? 'product-badge-free' : 'product-badge-paid'}`}>
                        {b.free ? 'GRATIS' : 'E-BOOK'}
                      </span>
                    </div>
                    <h3 className="product-title">{b.title}</h3>
                    <p className="product-author">
                      {b.authors?.slice(0, 2).join(', ') || 'Penulis tidak diketahui'}
                      {b.year ? ` · ${b.year}` : ''}
                    </p>
                    <p className={`product-price ${b.free ? 'product-price-free' : ''}`}>
                      {b.free ? 'Gratis dibaca' : formatRupiah(b.price || 0)}
                    </p>
                    <div className="product-actions">
                      <button type="button" className="btn btn-primary"
                        onClick={() => setReadingBook(b)}>
                        Baca
                      </button>
                      <button type="button" className="btn btn-ghost"
                        onClick={() => {
                          const next = favorites.filter((x) => x.id !== b.id);
                          setFavorites(next);
                          writeJson(favoritesKeyFor(user?.id), next);
                          onToast('Dihapus dari favorit');
                        }}>
                        ✕ Hapus
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}
          </>
        )}

        {section === 'profile' && (
          <>
            <h1>Profil & Kartu Anggota</h1>
            <div className="user-profile-grid">
              <section className="admin-profile-card">
                {user.photo ? (
                  <img className="admin-profile-photo" src={user.photo} alt="Foto profil" />
                ) : (
                  <span className="admin-profile-photo admin-avatar-fallback">◉</span>
                )}
                <label className="btn btn-primary">
                  📸 Ganti Foto Profil
                  <input type="file" accept="image/*" hidden onChange={onPhoto} />
                </label>
                <label className="admin-field">Nama
                  <input value={profileName} onChange={(e) => setProfileName(e.target.value)} />
                </label>
                <p className="admin-sub">{user.email} · anggota</p>
                <button type="button" className="btn btn-primary"
                  onClick={() => {
                    updateProfile({ name: profileName.trim() || user.name });
                    onToast('Profil disimpan ✓');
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
                  onClick={async () => {
                    try {
                      await changePassword({ currentPassword: passwords.old, newPassword: passwords.next });
                      setPasswords({ old: '', next: '' });
                      onToast('Kata sandi berhasil diperbarui.');
                    } catch (error) { onToast(error.message); }
                  }}>
                  Ganti Kata Sandi
                </button>
              </section>
              <section className="member-digital-card">
                <p className="auth-kicker">Kartu Anggota</p>
                <h2>PerpusKita</h2>
                <p><strong>{user.name}</strong><br />{user.email}<br />No. Anggota: {memberNo}</p>
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${qrData}`}
                  alt="QR kartu anggota"
                  width="150"
                  height="150"
                />
                <small>Tunjukkan QR ini ke petugas sirkulasi.</small>
              </section>
            </div>
          </>
        )}

        {section === 'settings' && (
          <>
            <h1>Pengaturan Akun</h1>
            <div className="admin-user-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  logout();
                  onToast('Sudah keluar. Sampai jumpa 👋');
                  onNavigate('home');
                }}
              >
                ➜ Keluar dari Akun
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
