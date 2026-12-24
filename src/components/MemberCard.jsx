// ============================================================
// components/MemberCard.jsx — kartu anggota digital 3D.
// Kartu miring mengikuti mouse dengan kilau hologram, berisi
// nama, NIM, nomor pengajuan, tenggat, dan QR code berisi
// data peminjaman untuk dipindai petugas sirkulasi.
// ============================================================
import { useRef } from 'react';

export default function MemberCard({ loan }) {
  const cardRef = useRef(null);

  function handleMove(e) {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    el.style.setProperty('--card-ry', `${x * 14}deg`);
    el.style.setProperty('--card-rx', `${-y * 10}deg`);
    el.style.setProperty('--shine-x', `${50 + x * 45}%`);
  }
  function handleLeave() {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--card-ry', '0deg');
    el.style.setProperty('--card-rx', '0deg');
    el.style.setProperty('--shine-x', '50%');
  }

  const due = new Date(loan.tanggalKembali).toLocaleDateString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
  const qrData = encodeURIComponent(
    `PerpusKita|${loan.nomor}|${loan.nama}|${loan.nim}|kembali:${loan.tanggalKembali.slice(0, 10)}|buku:${loan.books.map((b) => b.title).join('; ')}`,
  );

  return (
    <div className="member-card-scene">
      <div
        className="member-card"
        ref={cardRef}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
      >
        <div className="member-card-head">
          <span>Perpus<strong>Kita</strong></span>
          <span className="member-card-chip" aria-hidden="true" />
        </div>
        <div className="member-card-body">
          <div>
            <p className="member-card-label">Nama Anggota</p>
            <p className="member-card-name">{loan.nama}</p>
            <p className="member-card-label">NIM</p>
            <p className="member-card-nim">{loan.nim}</p>
            <p className="member-card-meta">
              Pengajuan #{loan.nomor} · {loan.books.length} buku<br />
              Kembali sebelum <strong>{due}</strong>
            </p>
          </div>
          <img
            className="member-card-qr"
            src={`https://api.qrserver.com/v1/create-qr-code/?size=132x132&margin=6&data=${qrData}`}
            alt="QR code data peminjaman"
            width="104"
            height="104"
            loading="lazy"
          />
        </div>
        <span className="member-card-shine" aria-hidden="true" />
      </div>
      <p className="book3d-hint">Tunjukkan QR ini ke petugas sirkulasi saat mengambil buku.</p>
    </div>
  );
}
