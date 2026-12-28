// ============================================================
// components/Header.jsx — navigasi atas.
// Di layar kecil menu berubah jadi hamburger (responsive, M10).
// Badge jumlah daftar pinjam memantul (animasi pop) tiap berubah.
// ============================================================
import { useEffect, useState, useRef } from 'react';
import { useBorrow } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { cachedSettings } from '../services/db.js';

const MENU = [
  { page: 'home', label: 'Beranda' },
  { page: 'room3d', label: 'Perpustakaan 3D' },
  { page: 'stats', label: 'Statistik' },
  { page: 'cart', label: 'Produk' },
  { page: 'about', label: 'Tentang' },
];

export default function Header({ page, onNavigate }) {
  const { items, cart } = useBorrow();
  const { user } = useAuth();
  const menuButton = useRef(null);
  const [open, setOpen] = useState(false); // menu mobile terbuka?
  const [scrolled, setScrolled] = useState(false); // halaman sudah di-scroll?
  const [pop, setPop] = useState(false); // animasi badge
  const [libraryName, setLibraryName] = useState(() => cachedSettings().libraryName || 'PerpusKita');
  useEffect(() => {
    const onSettings = (e) => setLibraryName(e.detail?.libraryName || cachedSettings().libraryName || 'PerpusKita');
    window.addEventListener('perpuskita-settings', onSettings);
    return () => window.removeEventListener('perpuskita-settings', onSettings);
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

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
    <header className={`header ${scrolled ? 'header-scrolled' : ''}`} onKeyDown={e => { if (open && e.key === 'Escape') { setOpen(false); menuButton.current?.focus(); } }}>
      <div className="container header-inner">
        <button type="button" className="logo" onClick={() => go('home')} aria-label={`${libraryName} — ke Beranda`}>
          <img loading="lazy" src="/logo-perpuskita.svg" alt="" width="34" height="34" />{' '}
          <span>{libraryName === 'PerpusKita' ? <>Perpus<em>Kita</em></> : libraryName}</span>
        </button>

        <button
          type="button"
          ref={menuButton}
          className="hamburger"
          aria-label={open ? 'Tutup menu' : 'Buka menu'}
          aria-expanded={open}
          aria-controls="main-navigation"
          onClick={() => setOpen((v) => !v)}
        >
          <span className={open ? 'bar bar-top-open' : 'bar'} />
          <span className={open ? 'bar bar-mid-open' : 'bar'} />
          <span className={open ? 'bar bar-bot-open' : 'bar'} />
        </button>

        <nav id="main-navigation" className={`nav ${open ? 'nav-open' : ''}`} aria-label="Menu utama">
          {MENU.map((item) => (
            <button
              key={item.page}
              type="button"
              className={`nav-link ${page === item.page ? 'nav-active' : ''}`}
              aria-current={page === item.page ? 'page' : undefined}
              aria-label={item.page === 'cart' && user && cart.length > 0
                ? `Produk, ${cart.length} buku di daftar beli` : undefined}
              title={item.page === 'cart' && user && cart.length > 0
                ? `${cart.length} buku di daftar beli` : undefined}
              onClick={() => go(item.page)}
            >
              {item.label}
              {item.page === 'cart' && user && cart.length > 0 && (
                <span className="badge" aria-hidden="true">{cart.length}</span>
              )}
            </button>
          ))}
          {user && (
            <>
              <button
                type="button"
                className={`nav-link ${page === 'borrow' ? 'nav-active' : ''}`}
                aria-current={page === 'borrow' ? 'page' : undefined}
                aria-label={items.length > 0 ? `Daftar Pinjam, ${items.length} buku` : undefined}
                title={items.length > 0 ? `${items.length} buku di daftar pinjam` : undefined}
                onClick={() => go('borrow')}
              >
                Daftar Pinjam
                {items.length > 0 && (
                  <span className={`badge ${pop ? 'badge-pop' : ''}`} aria-hidden="true">{items.length}</span>
                )}
              </button>
              <button
                type="button"
                className={`nav-link ${page === 'proposal' ? 'nav-active' : ''}`}
                aria-current={page === 'proposal' ? 'page' : undefined}
                onClick={() => go('proposal')}
              >
                Usulan Buku
              </button>
            </>
          )}
          {user ? (
            <button
              type="button"
              className={`nav-link nav-account ${page === 'dashboard' ? 'nav-active' : ''}`}
              aria-current={page === 'dashboard' ? 'page' : undefined}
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
        </nav>
      </div>
    </header>
  );
}
