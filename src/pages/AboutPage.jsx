// ============================================================
// pages/AboutPage.jsx — tentang aplikasi, tim pengembang,
// kontak, dan jam buka (dari pengaturan admin).
// ============================================================
import { useEffect, useState } from 'react';
import QrLink from '../components/QrLink.jsx';
import { cachedSettings } from '../services/db.js';

const TIM = [
  { nama: 'Andi Taufiq Zuhair Pangeran', nim: '1003250072', peran: 'Frontend — halaman katalog & pencarian' },
  { nama: 'Agung Bagaskara', nim: '1002250058', peran: 'Frontend — detail buku & daftar pinjam' },
  { nama: 'Yusuf Maulana', nim: '1003250028', peran: 'Integrasi API & dokumentasi' },
];

export default function AboutPage() {
  const [settings, setSettings] = useState(() => cachedSettings());

  useEffect(() => {
    const onSettings = (event) => {
      if (event.detail) setSettings((prev) => ({ ...prev, ...event.detail }));
    };
    window.addEventListener('perpuskita-settings', onSettings);
    return () => window.removeEventListener('perpuskita-settings', onSettings);
  }, []);

  const libraryName = settings.libraryName?.trim() || 'PerpusKita';
  const openHours = settings.openHours?.trim();

  return (
    <main className="container page-enter narrow">
      <h1>Tentang {libraryName}</h1>
      <p>
        {libraryName} adalah katalog buku perpustakaan kampus berbasis web.
        Mahasiswa dapat mencari buku, melihat detail, menyusun daftar pinjam,
        mengajukan peminjaman, dan mengusulkan buku baru — tanpa harus
        datang dan mengantre di rak untuk mengecek ketersediaan.
      </p>
      <p>
        Data buku katalog perpustakaan,
        antarmuka dibangun dengan <strong>React + Vite</strong>, dan tampilan
        dirancang responsif untuk HP, tablet, dan desktop.
      </p>

      <h2>Kontak &amp; Jam Buka</h2>
      <ul className="team-list">
        <li className="team-item">
          <strong>Hubungi Admin Perpustakaan</strong>
          <span>
            Masuk ke akunmu, lalu hubungi admin lewat dashboard atau
            notifikasi di dalam aplikasi. Pesanmu tercatat dan dibalas
            melalui notifikasi yang sama.
          </span>
        </li>
        <li className="team-item">
          <strong>Lokasi</strong>
          <span>
            Perpustakaan kampus Institut Teknologi Tangerang Selatan.
            Tanyakan denah rak buku yang kamu cari di halaman detail buku.
          </span>
        </li>
        {openHours && (
          <li className="team-item">
            <strong>Jam Buka</strong>
            <span>{openHours}</span>
          </li>
        )}
      </ul>

      <h2>Tim Pengembang</h2>
      <ul className="team-list">
        {TIM.map((anggota, i) => (
          <li className="team-item" key={anggota.nama} style={{ '--i': i }}>
            <strong>{anggota.nama}</strong>
            <span>
              {anggota.nim} — {anggota.peran}
            </span>
          </li>
        ))}
      </ul>

      <h2>Coba di HP Kamu</h2>
      <p>
        Scan QR ini buat buka {libraryName} dari HP kamu.
      </p>
      <QrLink url={window.location.origin} />
    </main>
  );
}
