// ============================================================
// App.jsx — komponen akar. Mengatur halaman yang aktif dengan
// state (navigasi sederhana tanpa library routing), toast
// notifikasi, dan membungkus aplikasi dengan BorrowProvider
// supaya Daftar Pinjam bisa diakses semua komponen.
// ============================================================
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BorrowProvider } from './context/BorrowContext.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
import { cachedSettings, fetchSettings } from './services/db.js';
import Header from './components/Header.jsx';
import Toast from './components/Toast.jsx';
import HomePage from './pages/HomePage.jsx';
import DetailRoute from './pages/DetailRoute.jsx';
const BorrowPage = lazy(() => import('./pages/BorrowPage.jsx'));
const ProposalPage = lazy(() => import('./pages/ProposalPage.jsx'));
const AboutPage = lazy(() => import('./pages/AboutPage.jsx'));
const StatsPage = lazy(() => import('./pages/StatsPage.jsx'));
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'));
// Ruang Baca 3D (Three.js) dimuat lazy: hanya diunduh saat
// halaman dibuka, supaya katalog utama tetap ringan.
const Room3DPage = lazy(() => import('./pages/Room3DPage.jsx'));

export default function App() {
  return (
    <AuthProvider>
      <BorrowProvider>
        <Shell />
      </BorrowProvider>
    </AuthProvider>
  );
}

function Shell() {
  const { user } = useAuth();
  const [page, setPageState] = useState(() => location.hash.replace('#/', '') || 'home');
  const setPage = (p) => { setPageState(p); if (location.hash !== `#/${p}`) location.hash = `/${p}`; };
  useEffect(() => {
    const onHash = () => setPageState(location.hash.replace('#/', '') || 'home');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [selectedBook, setSelectedBook] = useState(null);
  // Pengaturan perpustakaan dari database (cache dulu, lalu segar):
  // nama, jam buka, pengumuman, dan mode pemeliharaan mengikuti admin.
  const [settings, setSettings] = useState(() => cachedSettings());
  useEffect(() => {
    let alive = true;
    fetchSettings().then((fresh) => { if (alive) setSettings(fresh); }).catch(() => {});
    const onSettings = (e) => setSettings(e.detail || cachedSettings());
    window.addEventListener('perpuskita-settings', onSettings);
    return () => { alive = false; window.removeEventListener('perpuskita-settings', onSettings); };
  }, []);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  // Tema hijau tua + emas permanen gelap (tanpa tombol ganti tema).
  useEffect(() => {
    document.documentElement.dataset.theme = 'dark';
    try { localStorage.setItem('perpuskita-theme', 'dark'); } catch { /* abaikan */ }
  }, []);

  // Tampilkan toast, lalu hilangkan otomatis setelah 2,8 detik.
  function showToast(message) {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }

  // Pesan akun diblokir dari AuthContext tampil sebagai toast.
  useEffect(() => {
    const onAuthError = (e) => showToast(e.detail || 'Sesi berakhir. Silakan masuk lagi.');
    window.addEventListener('perpuskita-auth-error', onAuthError);
    return () => window.removeEventListener('perpuskita-auth-error', onAuthError);
  }, []);

  // Setiap pindah halaman, scroll kembali ke atas.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page]);

  function openBook(book) {
    localStorage.setItem('perpuskita-detail-from', page);
    setSelectedBook(book);
    try { sessionStorage.setItem('perpuskita-book:' + book.id, JSON.stringify(book)); } catch { /* storage may be unavailable */ }
    setPage('detail/' + encodeURIComponent(book.id));
  }

  // Dashboard admin tersendiri: tanpa header/footer halaman publik.
  const adminStandalone = page === 'dashboard' && !!user;
  // Mode pemeliharaan: publik ditutup, admin tetap bisa masuk dashboard.
  const maintenance = Boolean(settings.maintenance) && user?.role !== 'admin' && page !== 'login';

  return (
    <>
      {!adminStandalone && (
        <Header page={page} onNavigate={setPage} />
      )}
      {!adminStandalone && settings.announcement && (
        <div className="announcement-banner" role="status">{settings.announcement}</div>
      )}
      {maintenance ? (
        <main className="container page-enter center maintenance-page">
          <p className="maintenance-emoji">⚙</p>
          <h1>Sedang Pemeliharaan</h1>
          <p>PerpusKita sedang dirapikan. Silakan kembali lagi nanti.</p>
          <button type="button" className="btn btn-primary" onClick={() => setPage('login')}>
            Masuk sebagai Admin
          </button>
        </main>
      ) : (
        <Suspense fallback={<p className="center">Memuat halaman…</p>}>
      {page === 'home' && <HomePage onOpenBook={openBook} onToast={showToast} onNavigate={setPage} />}
      {(page === 'detail' || page.startsWith('detail/')) && (
        <DetailRoute
          key={page}
          encodedId={page.startsWith('detail/') ? page.slice(7) : ''}
          selectedBook={selectedBook}
          onBack={() => setPage(localStorage.getItem('perpuskita-detail-from') || 'cart')}
          onNavigate={setPage}
          onToast={showToast}
        />
      )}
      {page === 'room3d' && (
        <Room3DPage onOpenBook={openBook} onToast={showToast} onNavigate={setPage} />
      )}
      {page === 'borrow' && <BorrowPage onNavigate={setPage} onToast={showToast} />}
      {page === 'proposal' && <ProposalPage onNavigate={setPage} onToast={showToast} />}
      {page === 'stats' && <StatsPage onNavigate={setPage} onToast={showToast} />}
      {page === 'cart' && <ProductsPage onOpenBook={openBook} onNavigate={setPage} onToast={showToast} />}
      {(page === 'login' || page === 'register') && (
        <AuthPage mode={page} onNavigate={setPage} onToast={showToast} />
      )}
      {page === 'dashboard' && (
        <DashboardPage onNavigate={setPage} onToast={showToast} onOpenBook={openBook} />
      )}
      {page === 'about' && <AboutPage onNavigate={setPage} onToast={showToast} />}
      {!page.startsWith('detail/') && !['home','detail','room3d','borrow','proposal','stats','cart','login','register','dashboard','about'].includes(page) && (
        <main className="container page-enter center maintenance-page">
          <p className="maintenance-emoji"></p>
          <h1>404 — Halaman Tidak Ditemukan</h1>
          <p>Halaman yang kamu cari tidak ada di perpustakaan ini.</p>
          <button type="button" className="btn btn-primary" onClick={() => setPage('home')}>
            Kembali ke Beranda
          </button>
        </main>
      )}
        </Suspense>
      )}
      {!adminStandalone && (
      <footer className="footer">
        <div className="container footer-inner">
          <p className="footer-meta">
            {settings.libraryName || 'PerpusKita'} — Perpustakaan Digital Kampus
            {settings.openHours ? ` · Buka ${settings.openHours}` : ''}
          </p>
          <nav className="footer-links" aria-label="Menu kaki halaman">
            {[
              ['home', 'Beranda'], ['room3d', 'Perpustakaan 3D'], ['stats', 'Statistik'],
              ['cart', 'Produk'], ['borrow', 'Daftar Pinjam'], ['proposal', 'Usulan Buku'],
              ['about', 'Tentang'], [user ? 'dashboard' : 'login', user ? 'Dashboard' : 'Masuk'],
            ].map(([target, label]) => (
              <button key={target} type="button" className="footer-link" onClick={() => setPage(target)}>
                {label}
              </button>
            ))}
          </nav>
        </div>
      </footer>
      )}
      <Toast message={toast} />
    </>
  );
}
