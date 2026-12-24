// ============================================================
// pages/AboutPage.jsx — tentang aplikasi dan tim pengembang.
// Isi nama anggota kelompokmu di daftar TIM di bawah.
// ============================================================

const TIM = [
  { nama: 'Andi Taufiq Zuhair Pangeran', nim: '1003250072', peran: 'Frontend — halaman katalog & pencarian' },
  { nama: 'Agung Bagaskara', nim: '1002250058', peran: 'Frontend — detail buku & daftar pinjam' },
  { nama: 'Yusuf Maulana', nim: '1003250028', peran: 'Integrasi API & dokumentasi' },
];

export default function AboutPage() {
  return (
    <main className="container page-enter narrow">
      <h1>Tentang PerpusKita</h1>
      <p>
        PerpusKita adalah katalog buku perpustakaan kampus berbasis web.
        Mahasiswa dapat mencari buku, melihat detail, menyusun daftar pinjam,
        mengajukan peminjaman, dan mengusulkan buku baru — tanpa harus
        datang dan mengantre di rak untuk mengecek ketersediaan.
      </p>
      <p>
        Data buku katalog perpustakaan,
        antarmuka dibangun dengan <strong>React + Vite</strong>, dan tampilan
        dirancang responsif untuk HP, tablet, dan desktop.
      </p>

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
        Pindai QR ini untuk membuka PerpusKita di HP. Setelah ter-deploy,
        QR ini otomatis menunjuk ke alamat website resminya — cocok
        ditampilkan saat presentasi supaya dosen dan teman sekelas bisa
        mencoba langsung.
      </p>
      <p className="center">
        <img
          className="demo-qr"
          src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(window.location.origin)}`}
          alt="QR code menuju website PerpusKita"
          width="200"
          height="200"
          loading="lazy"
        />
      </p>
      <p className="center book-meta">{window.location.origin}</p>
    </main>
  );
}
