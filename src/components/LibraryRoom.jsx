// ============================================================
// components/LibraryRoom.jsx — ruangan perpustakaan 3D (CSS).
// Lemari rak diletakkan di dalam ruangan: dinding belakang,
// lantai kayu berperspektif, dinding samping, jendela bercahaya,
// lampu gantung, dan karpet. Mouse digerakkan -> ruangan
// bergeser parallax mengikuti kursor (seperti menoleh).
// Teknik: perspective + translateZ berlapis + CSS variable
// --rx/--ry yang diisi dari posisi mouse.
// ============================================================
import { useRef } from 'react';

export default function LibraryRoom({ children }) {
  const roomRef = useRef(null);

  function handleMouseMove(e) {
    const el = roomRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    // Posisi mouse dinormalisasi ke rentang -1 .. 1
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    el.style.setProperty('--ry', `${x * 5}deg`); // menoleh kiri-kanan
    el.style.setProperty('--rx', `${-y * 3.5}deg`); // menoleh atas-bawah
    el.style.setProperty('--lx', `${50 + x * 18}%`); // cahaya jendela ikut bergeser
  }

  function handleMouseLeave() {
    const el = roomRef.current;
    if (!el) return;
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--lx', '50%');
  }

  return (
    <div
      className="room"
      ref={roomRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className="room-scene">
        {/* Dinding belakang + jendela */}
        <div className="room-wall-back" aria-hidden="true">
          <span className="room-window room-window-left" />
          <span className="room-window room-window-right" />
        </div>
        {/* Dinding samping */}
        <div className="room-wall-left" aria-hidden="true" />
        <div className="room-wall-right" aria-hidden="true" />
        {/* Lantai kayu + karpet */}
        <div className="room-floor" aria-hidden="true">
          <span className="room-rug" />
        </div>
        {/* Lampu gantung */}
        <div className="room-lamp" aria-hidden="true">
          <span className="room-lamp-cord" />
          <span className="room-lamp-shade" />
          <span className="room-lamp-glow" />
        </div>
        {/* Berkas cahaya dari jendela */}
        <div className="room-light-beam" aria-hidden="true" />
        {/* Lemari rak buku di tengah ruangan */}
        <div className="room-shelf">{children}</div>
      </div>
    </div>
  );
}
