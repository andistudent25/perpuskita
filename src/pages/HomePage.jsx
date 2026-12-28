// ============================================================
// pages/HomePage.jsx — beranda: hero perpustakaan dengan kata
// sambutan. Nama perpustakaan, pengumuman, dan jam buka dari
// pengaturan admin (cachedSettings), bukan teks karangan.
// ============================================================
import { useEffect, useState } from 'react';
import { cachedSettings } from '../services/db.js';

export default function HomePage({ onNavigate }) {
  const [settings, setSettings] = useState(() => cachedSettings());

  // Pengaturan bisa diperbarui admin saat halaman terbuka.
  useEffect(() => {
    const onSettings = (event) => {
      if (event.detail) setSettings((prev) => ({ ...prev, ...event.detail }));
    };
    window.addEventListener('perpuskita-settings', onSettings);
    return () => window.removeEventListener('perpuskita-settings', onSettings);
  }, []);

  const libraryName = settings.libraryName?.trim() || 'PerpusKita';
  const announcement = settings.announcement?.trim();
  const openHours = settings.openHours?.trim();

  return (
    <main className="page-enter home-fit">
      {announcement && (
        <div className="announcement-banner" role="status">{announcement}</div>
      )}
      <section className="grand-hero">
        <div className="grand-hero-bg" aria-hidden="true" />
        <div className="grand-hero-veil" aria-hidden="true" />
        <div className="grand-hero-content container">
          <p className="grand-hero-kicker">{libraryName}</p>
          <h1 className="grand-hero-title">
            <span>Selamat Datang di</span>
            <span className="grand-hero-gold">{libraryName}</span>
          </h1>
          <p className="grand-hero-subtitle">
            Jelajahi dunia di balik setiap buku. Cari katalognya, baca
            bukunya, pinjam, beli, atau berjalanlah menyusuri lorong
            Perpustakaan 3D-nya.
          </p>
          {openHours && (
            <p className="grand-hero-subtitle" style={{ marginTop: '0.4rem' }}>
              Jam buka perpustakaan: <strong>{openHours}</strong>
            </p>
          )}
          <div className="grand-hero-cta">
            <button type="button" className="btn btn-primary" onClick={() => onNavigate?.('cart')}>
              Lihat Katalog Buku
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onNavigate?.('room3d')}>
              Masuk Perpustakaan 3D
            </button>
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
