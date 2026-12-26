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
import { getSettings } from './services/store.js';
import Header from './components/Header.jsx';
import Toast from './components/Toast.jsx';
import HomePage from './pages/HomePage.jsx';
import DetailRoute from './pages/DetailRoute.jsx';
const BookDetailPage = lazy(() => import('./pages/BookDetailPage.jsx'));
const BorrowPage = lazy(() => import('./pages/BorrowPage.jsx'));
const ProposalPage = lazy(() => import('./pages/ProposalPage.jsx'));
const AboutPage = lazy(() => import('./pages/AboutPage.jsx'));
const StatsPage = lazy(() => import('./pages/StatsPage.jsx'));
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'));
const CartPage = lazy(() => import('./pages/CartPage.jsx'));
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
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  // Mode gelap: pilihan disimpan di localStorage, awalnya ikut
  // pengaturan sistem operasi (prefers-color-scheme).
  const [theme] = useState('dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('perpuskita-theme', theme);
  }, [theme]);
  const toggleTheme = () => {};

  // Tampilkan toast, lalu hilangkan otomatis setelah 2,8 detik.
  function showToast(message) {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }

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
  const maintenance = getSettings().maintenance && !adminStandalone && page !== 'login';

  return (
    <>
      {!adminStandalone && (
        <Header page={page} onNavigate={setPage} theme={theme} onToggleTheme={toggleTheme} />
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
      {page === 'proposal' && <ProposalPage onToast={showToast} />}
      {page === 'stats' && <StatsPage />}
      {page === 'cart' && <ProductsPage onOpenBook={openBook} onNavigate={setPage} onToast={showToast} />}
      {(page === 'login' || page === 'register') && (
        <AuthPage mode={page} onNavigate={setPage} onToast={showToast} />
      )}
      {page === 'dashboard' && (
        <DashboardPage onNavigate={setPage} onToast={showToast} theme={theme} onToggleTheme={toggleTheme} />
      )}
      {page === 'about' && <AboutPage />}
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
        <div className="container">
          PerpusKita — Perpustakaan Digital Kampus
        </div>
      </footer>
      )}
      <Toast message={toast} />
    </>
  );
}
