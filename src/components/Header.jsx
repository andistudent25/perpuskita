// ============================================================
// components/Header.jsx — navigasi atas.
// Di layar kecil menu berubah jadi hamburger (responsive, M10).
// Badge jumlah daftar pinjam memantul (animasi pop) tiap berubah.
// ============================================================
import { useEffect, useState } from 'react';
import { useBorrow } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const MENU = [
  { page: 'home', label: 'Beranda' },
  { page: 'room3d', label: 'Perpustakaan 3D' },
  { page: 'stats', label: 'Statistik' },
  { page: 'cart', label: 'Produk' },
  { page: 'keranjang', label: 'Keranjang' },
  { page: 'about', label: 'Tentang' },
];

export default function Header({ page, onNavigate, theme, onToggleTheme }) {
  const { items, cart } = useBorrow();
  const { user } = useAuth();
  const [open, setOpen] = useState(false); // menu mobile terbuka?
  const [scrolled, setScrolled] = useState(false); // halaman sudah di-scroll?
  const [pop, setPop] = useState(false); // animasi badge

  // Bayangan header muncul setelah halaman di-scroll sedikit.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Setiap jumlah daftar pinjam berubah, badge memantul sekali.
  useEffect(() => {
    if (items.length === 0) return;
    setPop(true);
    const t = setTimeout(() => setPop(false), 400);
    return () => clearTimeout(t);
  }, [items.length]);

  function go(target) {
    setOpen(false);
    onNavigate(target);
  }

  return (
    <header className={`header ${scrolled ? 'header-scrolled' : ''}`}>
      <div className="container header-inner">
        <button type="button" className="logo" onClick={() => go('home')}>
          <img loading="lazy" src="/logo-perpuskita.svg" alt="Logo PerpusKita" width="34" height="34" /> <span>Perpus<em>Kita</em></span>
        </button>

        <button
          type="button"
          className="hamburger"
          aria-label="Buka menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={open ? 'bar bar-top-open' : 'bar'} />
          <span className={open ? 'bar bar-mid-open' : 'bar'} />
          <span className={open ? 'bar bar-bot-open' : 'bar'} />
        </button>

        <nav className={`nav ${open ? 'nav-open' : ''}`} aria-label="Menu utama">
          {MENU.filter((item) => item.page !== 'keranjang' || (user && user.role !== 'admin')).map((item) => (
            <button
              key={item.page}
              type="button"
              className={`nav-link ${page === item.page ? 'nav-active' : ''}`}
              onClick={() => go(item.page)}
            >
              {item.label}
              {item.page === 'borrow' && user && items.length > 0 && (
                <span className={`badge ${pop ? 'badge-pop' : ''}`}>
                  {items.length}
                </span>
              )}
              {item.page === 'cart' && user && cart.length > 0 && (
                <span className="badge">{cart.length}</span>
              )}
            </button>
          ))}
          {user ? (
            <button
              type="button"
              className={`nav-link nav-account ${page === 'dashboard' ? 'nav-active' : ''}`}
              onClick={() => go('dashboard')}
            >
              {user.role === 'admin' ? '' : '●'} {user.name.split(' ')[0]}
            </button>
          ) : (
            <>
              <button type="button" className="nav-link" onClick={() => go('login')}>
                Masuk
              </button>
              <button type="button" className="nav-link nav-register" onClick={() => go('register')}>
                Daftar
              </button>
            </>
          )}
          {/* Tombol mode gelap/terang dengan ikon berputar */}
          <button
            type="button"
            className="theme-toggle"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            title={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
          >
            <span key={theme} className="theme-toggle-icon" aria-hidden="true">
              {theme === 'dark' ? '☀' : '☾'}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}
