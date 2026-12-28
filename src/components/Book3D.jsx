// ============================================================
// components/Book3D.jsx — buku tiga dimensi yang bisa dibuka
// dan halamannya dibalik satu-satu, seperti buku nyata.
// Murni CSS 3D Transform (tanpa library).
//
// Cara kerjanya:
// - .book3d-scene memberi perspective (kedalaman ruang 3D).
// - Sampul berputar pada sumbu Y, engsel di tepi kiri
//   (transform-origin: left), persis membuka buku.
// - Isi buku dibagi menjadi beberapa "lembar" (leaf). Tiap
//   lembar punya sisi depan & belakang (backface-visibility),
//   dan bisa dibalik satu-satu dengan tombol Berikutnya /
//   Sebelumnya. Lembar yang sudah dibalik menumpuk di kiri.
// - Sampul memakai coverUrl bertanda tangan (buku database /
//   penyesuaian admin) bila ada, selain itu sampul Open Library;
//   bila kosong/gagal dimuat tampil placeholder inisial judul.
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { coverUrl } from '../services/api.js';
import { bookPullSound, pageFlipSound } from '../services/sounds.js';
import { useAuth } from '../context/AuthContext.jsx';
import { splitIntoPages } from '../utils/readerPages.js';
import useSettings from '../hooks/useSettings.js';

function initialsOf(title) {
  const words = String(title || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'PK';
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

export default function Book3D({ book, description, autoOpen = false, onNeedLogin, onOpenChange }) {
  const { user } = useAuth();
  return (
    <BookReader
      book={book}
      description={description}
      autoOpen={autoOpen}
      onNeedLogin={onNeedLogin}
      onOpenChange={onOpenChange}
      member={Boolean(user)}
    />
  );
}

export function BookReader({ book, description, autoOpen = false, onNeedLogin, onOpenChange, member = false }) {
  // Pengunjung tanpa akun: baca dibatasi 5 halaman (2 lembar dibalik).
  const maxFlipped = member ? Infinity : 2;
  const [fontScale, setFontScale] = useState(() => Number(localStorage.getItem('perpuskita-read-font')) || 1);
  const [open, setOpen] = useState(autoOpen);
  const [flipped, setFlipped] = useState(0); // jumlah lembar yang sudah dibalik
  const [coverFailed, setCoverFailed] = useState(false);

  const cover = book.coverSrc || book.coverUrl || book.cover || coverUrl(book.coverId, 'L');

  useEffect(() => { setFlipped(0); }, [description, book.id]);
  useEffect(() => { setOpen(autoOpen); }, [book.id, autoOpen]);
  useEffect(() => { setCoverFailed(false); }, [cover]);
  useEffect(() => { onOpenChange?.(open); }, [open, onOpenChange]);

  const settings = useSettings();
  const loanDays = Number(settings.loanDays) || 14;
  const fallbackText =
    'Buku ini tersedia di Perpustakaan Kampus. Tambahkan ke Daftar Pinjam, ' +
    'isi form peminjaman, lalu ambil bukunya di meja sirkulasi dengan menunjukkan NIM. ' +
    `Masa pinjam ${loanDays} hari dan dapat diperpanjang satu kali selama tidak ada antrean. ` +
    'Selamat membaca, semoga buku ini membantu kuliah dan tugasmu.';
  const pages = useMemo(
    () => splitIntoPages(description || fallbackText),
    [description, fallbackText],
  );
  // Pasangkan halaman menjadi lembar: [depan, belakang]
  const leaves = [];
  for (let i = 0; i < pages.length; i += 2) {
    leaves.push([pages[i], pages[i + 1] || '— selesai —']);
  }
  const totalLeaves = Math.max(1, leaves.length);
  // Indikator mulai dari 1: belum ada lembar dibalik = Lembar 1.
  const currentLeaf = Math.min(flipped + 1, totalLeaves);

  function toggleBook() {
    if (!open) bookPullSound();
    else pageFlipSound();
    setOpen((v) => !v);
    setFlipped(0);
  }

  return (
    <div
      className="book3d-wrap"
      style={{ fontSize: `${fontScale}rem`, position: 'relative', zIndex: 1, maxWidth: '100%', marginInline: 'auto' }}
    >
      <div className="book3d-fontbar">
        <button
          type="button"
          className="btn btn-ghost"
          aria-label="Perkecil huruf bacaan"
          onClick={() => { const v = Math.max(0.85, fontScale - 0.1); setFontScale(v); localStorage.setItem('perpuskita-read-font', String(v)); }}
        >
          A−
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          aria-label="Perbesar huruf bacaan"
          onClick={() => { const v = Math.min(1.4, fontScale + 0.1); setFontScale(v); localStorage.setItem('perpuskita-read-font', String(v)); }}
        >
          A+
        </button>
      </div>
      <div
        className={`book3d-scene ${open ? 'book3d-open' : ''}`}
        style={{ maxWidth: '100%' }}
        role="button"
        tabIndex={0}
        aria-pressed={open}
        aria-label={
          open ? `Tutup buku ${book.title}` : `Buka buku ${book.title} untuk membaca isinya`
        }
        onClick={toggleBook}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleBook();
          }
        }}
      >
        <span className="book3d-book">
          {/* Lembar-lembar isi buku */}
          {leaves.map(([front, back], i) => (
            <span
              key={i}
              className={`book3d-leaf ${i < flipped ? 'book3d-leaf-flipped' : ''}`}
              style={{ zIndex: i < flipped ? i + 1 : leaves.length * 2 - i + 1 }}
            >
              <span className="book3d-leaf-face book3d-leaf-front">
                <span className="book3d-page-text" tabIndex={open && i === flipped ? 0 : -1} onClick={(e) => { if (open) e.stopPropagation(); }} onKeyDown={(e) => e.stopPropagation()}>{front}</span>
                <span className="book3d-page-foot">{i * 2 + 1}</span>
              </span>
              <span className="book3d-leaf-face book3d-leaf-back">
                <span className="book3d-page-text" tabIndex={open && i === flipped - 1 ? 0 : -1} onClick={(e) => { if (open) e.stopPropagation(); }} onKeyDown={(e) => e.stopPropagation()}>{back}</span>
                <span className="book3d-page-foot">{i * 2 + 2}</span>
              </span>
            </span>
          ))}

          {/* Sampul belakang (dasar buku) */}
          <span className="book3d-back-cover" aria-hidden="true" />
          {/* Tepi tumpukan halaman di sisi kanan */}
          <span className="book3d-pages-edge" aria-hidden="true" />

          {/* Sampul depan yang berputar membuka */}
          <span className="book3d-cover">
            <span className="book3d-cover-front">
              {cover && !coverFailed ? (
                <img
                  loading="lazy"
                  src={cover}
                  alt=""
                  className="book3d-cover-img"
                  onError={() => setCoverFailed(true)}
                />
              ) : (
                <span className="book3d-cover-fallback">
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'grid',
                      placeItems: 'center',
                      width: '4.2rem',
                      height: '4.2rem',
                      borderRadius: '50%',
                      border: '2px solid #d9b45b',
                      color: '#d9b45b',
                      fontSize: '1.5rem',
                      fontWeight: 900,
                      letterSpacing: '0.08em',
                    }}
                  >
                    {initialsOf(book.title)}
                  </span>
                  <strong>{book.title}</strong>
                  <small>{(book.authors || []).join(', ')}</small>
                </span>
              )}
              <span className="book3d-cover-shine" aria-hidden="true" />
            </span>
            {/* Bagian dalam sampul = halaman judul */}
            <span className="book3d-cover-back">
              <span className="book3d-page-title">{book.title}</span>
              <span className="book3d-page-author">
                {(book.authors || []).join(', ') || 'Penulis tidak diketahui'}
              </span>
              <span className="book3d-page-foot">PerpusKita · Perpustakaan Kampus</span>
            </span>
          </span>

          {/* Punggung buku di sisi kiri */}
          <span className="book3d-spine" aria-hidden="true" />
        </span>
        <span className="book3d-shadow" aria-hidden="true" />
      </div>

      {open ? (
        <div className="book3d-controls">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => { pageFlipSound(); setFlipped((f) => Math.max(0, f - 1)); }}
            disabled={flipped === 0}
          >
            ‹ Sebelumnya
          </button>
          <span className="book3d-page-indicator">
            {`Lembar ${currentLeaf} dari ${totalLeaves}`}
            {!member && flipped >= maxFlipped ? ' · batas 5 halaman pengunjung' : ''}
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              if (flipped >= maxFlipped) { onNeedLogin?.(); return; }
              pageFlipSound();
              setFlipped((f) => Math.min(leaves.length, f + 1));
            }}
            disabled={totalLeaves <= 1 || flipped >= leaves.length}
          >
            Berikutnya ›
          </button>
        </div>
      ) : (
        <p className="book3d-hint">Klik bukunya untuk membuka</p>
      )}
    </div>
  );
}
