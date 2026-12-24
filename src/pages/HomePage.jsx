// ============================================================
// pages/HomePage.jsx — beranda: hero perpustakaan megah dengan
// kata sambutan dan animasi. Katalog buku ada di menu lain,
// beranda cukup menyambut pengunjung.
// ============================================================
import { getSettings } from '../services/store.js';

export default function HomePage({ onNavigate }) {
  const announcement = getSettings().announcement;
  return (
    <main className="page-enter home-fit">
      {announcement && (
        <div className="announcement-banner" role="status">{announcement}</div>
      )}
      <section className="grand-hero">
        <div className="grand-hero-bg" aria-hidden="true" />
        <div className="grand-hero-veil" aria-hidden="true" />
        <div className="grand-hero-content container">
          <p className="grand-hero-kicker">PerpusKita</p>
          <h1 className="grand-hero-title">
            <span>Selamat Datang di</span>
            <span className="grand-hero-gold">PerpusKita</span>
          </h1>
          <p className="grand-hero-subtitle">
            Jelajahi dunia di balik setiap buku. Cari katalognya, baca
            bukunya, pinjam, beli, atau berjalanlah menyusuri lorong
            Perpustakaan 3D-nya.
          </p>
          <div className="grand-hero-cta">
            <button type="button" className="btn btn-primary" onClick={() => onNavigate?.('cart')}>Lihat Katalog Buku</button>
            <button type="button" className="btn btn-ghost" onClick={() => onNavigate?.('room3d')}>Masuk Perpustakaan 3D</button>
          </div>
          <div className="grand-hero-chips" aria-hidden="true">
            <span>Perpustakaan 3D</span>
            <span>Buku 3D Dibuka &amp; Dibalik</span>
            <span>Kartu Anggota QR</span>
            <span>Denah Lokasi Rak</span>
          </div>
        </div>
      </section>

    </main>
  );
}
