// ============================================================
// pages/UserDashboard.jsx — dashboard user lengkap, gaya desain
// sama dengan dashboard admin (sidebar kiri, responsif).
// Isi: ringkasan, daftar pinjam, usulan buku + statusnya,
// buku saya (e-book terbeli), pesanan saya, upload buku,
// favorit, notifikasi, profil + kartu anggota QR, pengaturan.
// ============================================================
import { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useBorrow, formatRupiah, loanFine } from '../context/BorrowContext.jsx';
import {
  readJson, writeJson, logActivity, getCategories,
  ORDERS_KEY, PROPOSALS_KEY,
} from '../services/store.js';
import BorrowPage from './BorrowPage.jsx';
import { coverUrl } from '../services/api.js';
import ProposalPage from './ProposalPage.jsx';

const FAVORITES_KEY = 'perpuskita-favorites';

export default function UserDashboard({ onNavigate, onToast, theme, onToggleTheme }) {
  const { user, logout, updateProfile } = useAuth();
  const { loans, cart } = useBorrow();
  const [section, setSection] = useState('overview');
  const [showNotif, setShowNotif] = useState(false);
  const [profileName, setProfileName] = useState(user?.name || '');
  const [passwords, setPasswords] = useState({ old: '', next: '' });
  const [uploadForm, setUploadForm] = useState({
    title: '', author: '', category: 'Koleksi Umum', free: true, price: 50000,
  });
  const [favorites, setFavorites] = useState(() => readJson(FAVORITES_KEY, []));

  const orders = readJson(ORDERS_KEY, []).filter((o) => o.email === user.email);
  const myProposals = readJson(PROPOSALS_KEY, []).filter(
    (p) => p.namaPengusul === user.name,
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
  const notifications = [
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
    ['♥ Favorit', favorites.length],
    ['Rp Denda berjalan', formatRupiah(totalFine)],
    ['Di keranjang', cart.length],
  ];

  function onPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateProfile({ photo: reader.result });
      onToast('Foto profil diperbarui 📸');
    };
    reader.readAsDataURL(file);
  }

  function submitUpload(e) {
    e.preventDefault();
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

  const MENU = [
    ['overview', 'Ringkasan Saya'],
    ['loans', 'Daftar Pinjam'],
    ['proposal', 'Usulan Buku'],
    ['mybooks', 'Buku Saya'],
    ['orders', 'Pesanan Saya'],
    ['upload', '↑ Upload Buku'],
    ['favorites', '♥ Favorit'],
    ['profile', '● Profil & Kartu Anggota'],
    ['settings', '⚙ Pengaturan Akun'],
  ];

  const qrData = encodeURIComponent(
    `PerpusKita|anggota|${user.name}|${user.email}`,
  );

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar user-sidebar">
        <div className="admin-brand"><img src="/logo-perpuskita.svg" alt="Logo PerpusKita" width="30" height="30" /> <span>Perpus<em>Kita</em></span></div>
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
        <nav className="admin-menu" aria-label="Menu user">
          {MENU.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={section === key ? 'admin-menu-active' : ''}
              onClick={() => setSection(key)}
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
              onToast('Sudah keluar. Sampai jumpa 👋');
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
            <h1>Halo, {user.name.split(' ')[0]}</h1>
            <div className="admin-card">
              <h3>Target Baca Tahunan</h3>
              <p className="admin-sub">Target {Number(localStorage.getItem('perpuskita-read-target')) || 12} buku · lencana: {[loans.length>=1&&'Pembaca Rajin',myUploads.length>=1&&'Penulis Terbit',favorites.length>=3&&'Kolektor Favorit'].filter(Boolean).join(' · ')||'belum ada'}</p>
              <p className="admin-sub">Laporan penulis: terposting {myUploads.filter((b)=>b.status==='posted').length} · moderasi {myUploads.filter((b)=>b.status==='menunggu'||b.status==='proses').length} · acara diumumkan admin di beranda.</p>
            </div>
            <p className="admin-sub">Ringkasan aktivitas perpustakaanmu.</p>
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
              <ul className="admin-list">
                {loans.map((l) => (
                  <li key={l.id}>
                    <span>{l.books.map((b) => b.title).join(', ')}</span>
                    <small>tenggat {new Date(l.tanggalKembali).toLocaleDateString('id-ID')}</small>
                  </li>
                ))}
              </ul>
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
            <p className="admin-sub">E-book yang sudah kamu beli dan buku yang kamu upload, siap dibaca.</p>
            {myBooks.length === 0 ? (
              <p className="admin-sub">Belum ada e-book terbeli. Lihat halaman Produk untuk membeli.</p>
            ) : (
              <ul className="admin-list">
                {myBooks.map((b, i) => (
                  <li key={i}>
                    <span>{b.title}</span>
                    <span className="admin-user-actions">
                      <button type="button" className="btn btn-primary"
                        onClick={() => onNavigate('cart')}>
                        Baca di Produk
                      </button>
                      {b.pdfData && (
                        <a className="btn btn-ghost" href={b.pdfData}
                          download={b.pdfName || `${b.title}.pdf`}>
                          ↓ PDF Asli
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {section === 'orders' && (
          <>
            <h1>Pesanan Saya</h1>
            <p className="admin-sub">Riwayat checkout dan statusnya.</p>
            {orders.length === 0 ? (
              <p className="admin-sub">Belum ada pesanan.</p>
            ) : (
              <ul className="admin-list">
                {orders.map((o) => (
                  <li key={`${o.id}-${o.at}`}>
                    <span>
                      #{o.id} <small>· {o.books.map((b) => b.title).join(', ')}</small>
                      <small> · {new Date(o.at).toLocaleString('id-ID')}</small>
                    </span>
                    <span className="admin-user-actions">
                      <strong>{formatRupiah(o.total)}</strong>
                      <small className="admin-role">{o.status.toUpperCase()}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {section === 'upload' && (
          <>
            <h1>Upload Buku</h1>
            <p className="admin-sub">Bagikan buku/e-book karyamu. Upload tidak langsung tampil di publik: admin mengecek dan menyetujui dulu, harga usulanmu bisa diatur admin.</p>
            <form className="admin-form" onSubmit={submitUpload}>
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
              <label>Ajukan harga yang kamu mau (Rp) — admin yang memutuskan final
                <input type="number" min="0" step="1000" value={uploadForm.price}
                  placeholder="Contoh: 75000 (0 = gratis)"
                  onChange={(e) => setUploadForm({ ...uploadForm, price: e.target.value })} />
              </label>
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
              <button type="submit" className="btn btn-primary">↑ Upload Buku</button>
            </form>
          </>
        )}

        {section === 'favorites' && (
          <>
            <h1>Favorit</h1>
            <p className="admin-sub">Buku yang kamu tandai untuk dibaca nanti. Tandai dari halaman Produk dengan tombol ♥.</p>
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
                        onClick={() => onNavigate('cart')}>
                        Baca
                      </button>
                      <button type="button" className="btn btn-ghost"
                        onClick={() => {
                          const next = favorites.filter((x) => x.id !== b.id);
                          setFavorites(next);
                          writeJson(FAVORITES_KEY, next);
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
            <p className="admin-sub">Foto, nama, kata sandi, dan kartu anggota digitalmu.</p>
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
                    onToast('Kata sandi diganti 🔐');
                  }}>
                  Ganti Kata Sandi
                </button>
              </section>
              <section className="member-digital-card">
                <p className="auth-kicker">Kartu Anggota</p>
                <h2>PerpusKita</h2>
                <p><strong>{user.name}</strong><br />{user.email}</p>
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
            <p className="admin-sub">Tema tampilan dan sesi akunmu.</p>
            <div className="admin-user-actions">
              <button type="button" className="btn btn-primary" onClick={onToggleTheme}>
                {theme === 'dark' ? '☀ Beralih ke Tema Terang' : '☾ Beralih ke Tema Gelap'}
              </button>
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
