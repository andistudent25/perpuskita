// ============================================================
// pages/Room3DPage.jsx — Perpustakaan 3D yang bisa dijelajahi
// seperti manusia berjalan (Three.js / WebGL).
//
// - Berjalan dengan WASD / tombol panah (← → untuk menoleh),
//   seret mouse untuk melihat sekeliling, Shift untuk berlari.
// - Lorong-lorong rak panjang berisi ratusan buku; arahkan
//   bidikan ke buku lalu klik / tekan E untuk mengambilnya.
// - Meja ADMIN / Sirkulasi: upload buku baru (langsung muncul
//   di rak Koleksi Baru), proses peminjaman, dan pengembalian.
// - Mode Tur: kamera berjalan sendiri menyusuri lorong.
// Halaman dimuat lazy supaya katalog utama tetap ringan.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import AppDialog from '../components/AppDialog.jsx';
import * as THREE from 'three';
import { coverUrl, fetchBookDetail, fetchBooksBySubject } from '../services/api.js';
import Book3D from '../components/Book3D.jsx';
import { bookPrice, formatRupiah, loanFine, useBorrow } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { isFreeBook } from './ProductsPage.jsx';
import { ErrorState, LoadingSkeleton } from '../components/StatusViews.jsx';
import { loadAisles } from '../utils/loadAisles.js';
import { createLatestRequest } from '../utils/latestRequest.js';
import { bookPullSound, isMuted, setMuted, successSound } from '../services/sounds.js';

const AISLES = [
  { subject: 'programming', label: 'Blok A · Pemrograman' },
  { subject: 'science', label: 'Blok B · Sains' },
  { subject: 'history', label: 'Blok C · Sejarah' },
  { subject: 'fiction', label: 'Blok D · Fiksi' },
];
const SPINE_COLORS = [
  '#1d6f5c', '#b3261e', '#274690', '#7b4b94', '#c46a1b', '#0f766e',
  '#9d2c4a', '#3f6212', '#1e40af', '#92400e', '#6d28d9', '#065f46',
  '#a16207', '#155e75', '#831843', '#365314',
];
const CUSTOM_KEY = 'perpuskita-custom-books';

function loadCustomBooks() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_KEY)) || [];
  } catch {
    return [];
  }
}

export default function Room3DPage({ onOpenBook, onToast, onNavigate }) {
  const mountRef = useRef(null);
  const wrapRef = useRef(null);
  const apiRef = useRef(null);
  const descriptions = useRef(null);
  if (!descriptions.current) descriptions.current = createLatestRequest();
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [catalogWarning, setCatalogWarning] = useState(false);
  const [selected, setSelected] = useState(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [fineQris, setFineQris] = useState(null);
  const [nearAdmin, setNearAdmin] = useState(false);
  const [floatDismissed, setFloatDismissed] = useState(false);
  const deskButton = useRef(null);
  const [selectedDesc, setSelectedDesc] = useState(null);
  const [aimLabel, setAimLabel] = useState('');
  const [zone, setZone] = useState('Pintu Masuk');
  const [adminOpen, setAdminOpen] = useState(false);
  const readerPanel = useRef(null);
  const servicePanel = useRef(null);
  const [adminTab, setAdminTab] = useState('upload');
  const [touring, setTouring] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  const fullWanted = useRef(false);
  const [fps, setFps] = useState(0);
  const [night, setNight] = useState(false);
  const [locateQuery, setLocateQuery] = useState('');
  const [pos, setPos] = useState({ x: 0, z: 13.5, yaw: Math.PI });
  const [catalogTitles, setCatalogTitles] = useState([]);
  const [customBooks, setCustomBooks] = useState(loadCustomBooks);
  const [uploadForm, setUploadForm] = useState({ title: '', authors: '', year: '', shelf: 'koleksi-baru' });
  const [borrowForm, setBorrowForm] = useState({ nama: '', nim: '' });
  const {
    items, addBook, removeBook, clearBooks, isBorrowed,
    loans, addLoan, returnLoan, payFine, addToCart, inCart,
  } = useBorrow();
  const { user } = useAuth();
  // Meja admin (upload/pinjam/denda/kembali/beli) hanya untuk yang login.
  function openAdmin(tab) {
    if (!user) {
      onToast?.('Masuk atau daftar dulu untuk memakai Meja Admin ');
      onNavigate?.('login');
      return;
    }
    setFloatDismissed(false);
    if (tab) setAdminTab(tab);
    setAdminOpen(true);
  }

  useEffect(() => {
    const panel = readerOpen ? readerPanel.current : adminOpen ? servicePanel.current : null;
    if (!panel) return;
    const previous = document.activeElement;
    panel.querySelector('button')?.focus({ preventScroll: true });
    const onKey = (event) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      event.stopPropagation();
      if (readerOpen) setReaderOpen(false);
      else setAdminOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [readerOpen, adminOpen]);

  useEffect(() => {
    if (!nearAdmin) setFloatDismissed(false);
  }, [nearAdmin]);

  useEffect(() => {
    if (!nearAdmin || floatDismissed || adminOpen || readerOpen) return;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setFloatDismissed(true);
      deskButton.current?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [nearAdmin, floatDismissed, adminOpen, readerOpen]);

  useEffect(() => {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(customBooks));
  }, [customBooks]);

  useEffect(() => {
    const top = loans[0]?.title;
    apiRef.current?.setBoard([
      'Selamat datang di',
      'PerpusKita',
      top ? `Terakhir dipinjam:` : 'Jam buka 08.00 - 21.00',
      top || 'Selamat membaca!',
    ]);
  }, [loans, status]);

  // Saat panel baca/admin terbuka, buku 3D di tangan disembunyikan
  // supaya tidak menutupi layar.
  useEffect(() => {
    apiRef.current?.setCarriedVisible(!(readerOpen || adminOpen));
  }, [readerOpen, adminOpen, selected]);

  // Layar penuh: masuk/keluar fullscreen, ukuran canvas mengikuti
  // otomatis lewat ResizeObserver di dalam scene.
  // Layar penuh yang kokoh: coba fullscreen bawaan browser; bila
  // browser langsung mengeluarkannya lagi (terjadi di sebagian
  // Chrome/Linux), otomatis beralih ke mode penuh cadangan yang
  // memenuhi seluruh jendela dan tetap bisa keluar dengan Esc.
  useEffect(() => {
    const onChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active) fullWanted.current = false;
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && pseudoFull) {
        fullWanted.current = false;
        setPseudoFull(false);
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
    };
  }, [pseudoFull]);

  async function toggleFullscreen() {
    if (pseudoFull || (isFullscreen && !document.fullscreenElement)) {
      fullWanted.current = false;
      setPseudoFull(false);
      setIsFullscreen(false);
      return;
    }
    if (document.fullscreenElement) {
      fullWanted.current = false;
      await document.exitFullscreen().catch(() => {});
      return;
    }
    fullWanted.current = true;
    try {
      await wrapRef.current?.requestFullscreen({ navigationUI: 'hide' });
      if (!document.fullscreenElement) {
        setPseudoFull(true);
        setIsFullscreen(true);
      }
    } catch {
      try {
        await wrapRef.current?.requestFullscreen();
        if (!document.fullscreenElement) {
          setPseudoFull(true);
          setIsFullscreen(true);
        }
      } catch {
        setPseudoFull(true);
        setIsFullscreen(true);
      }
    }
  }

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    const controller = new AbortController();
    (async () => {
      const aisleBooks = await loadAisles(AISLES, fetchBooksBySubject, { signal: controller.signal });
      if (disposed || !mountRef.current) return;
      setCatalogWarning(aisleBooks.some(aisle => aisle.unavailable));
      setCatalogTitles(
        [...new Set([
          ...aisleBooks.flatMap((a) => a.books.map((b) => b.title)),
          ...loadCustomBooks().map((b) => b.title),
        ])],
      );
      try {
      cleanup = initLibrary(mountRef.current, aisleBooks, loadCustomBooks(), {
        onSelect: (book) => {
          if (disposed) return;
          const request = descriptions.current.start();
          setSelected(book);
          setReaderOpen(true);
          setSelectedDesc(null);
          if (!book.custom) {
            fetchBookDetail(book.id, { signal: request.signal })
              .then((d) => !disposed && request.isCurrent() && setSelectedDesc(d.description))
              .catch(() => {});
          }
        },
        onAim: (label) => !disposed && setAimLabel(label),
        onZone: (z) => !disposed && setZone(z),
        onAdmin: () => !disposed && openAdmin(),
        onNearAdmin: (v) => !disposed && setNearAdmin(v),
        onTourEnd: () => !disposed && setTouring(false),
        onFps: (v) => !disposed && setFps(v),
        onPos: (v) => !disposed && setPos(v),
      }, apiRef);
      setStatus('success');
      } catch (err) {
        if (!disposed) {
          setErrorMsg(`Perpustakaan 3D error: ${err.message}`);
          setStatus('error');
        }
      }
    })();
    return () => {
      disposed = true;
      descriptions.current.cancel();
      controller.abort();
      cleanup();
    };
  }, []);

  function handleUpload(e) {
    e.preventDefault();
    if (!uploadForm.title.trim() || !uploadForm.authors.trim()) {
      onToast('Judul dan penulis wajib diisi');
      return;
    }
    const book = {
      id: `custom-${Date.now()}`,
      title: uploadForm.title.trim(),
      authors: uploadForm.authors.split(',').map((s) => s.trim()).filter(Boolean),
      year: uploadForm.year ? Number(uploadForm.year) : null,
      coverId: null,
      subjects: ['Koleksi Baru'],
      shelf: uploadForm.shelf,
      custom: true,
    };
    setCustomBooks((prev) => [...prev, book]);
    setCatalogTitles((prev) => [...new Set([...prev, book.title])]);
    apiRef.current?.addCustomBook(book);
    setUploadForm({ title: '', authors: '', year: '', shelf: uploadForm.shelf });
    successSound();
    onToast(`“${book.title}” ter-upload dan sudah ditaruh di rak pilihanmu`);
  }

  function handleBorrow(e) {
    e.preventDefault();
    if (items.length === 0) {
      onToast('Daftar pinjam masih kosong, ambil buku dari rak dulu');
      return;
    }
    if (!borrowForm.nama.trim() || !borrowForm.nim.trim()) {
      onToast('Nama dan NIM wajib diisi');
      return;
    }
    addLoan({
      nama: borrowForm.nama,
      nim: borrowForm.nim,
      tanggal: new Date().toISOString().slice(0, 10),
      books: items,
      nomor: Math.floor(1000 + Math.random() * 9000),
    });
    clearBooks();
    setBorrowForm({ nama: '', nim: '' });
    successSound();
    onToast('Peminjaman diproses admin. Selamat membaca!');
  }

  return (
    <main className="container page-enter">
      <h1 className="center">Perpustakaan 3D</h1>
      <p className="center shelf-subtitle">
        Berjalanlah menyusuri lorong rak seperti di perpustakaan sungguhan.
        <strong> WASD / panah</strong> untuk berjalan & menoleh, <strong>seret mouse</strong> untuk
        melihat, <strong>klik / E</strong> untuk mengambil buku, <strong>Shift</strong> untuk berlari.
      </p>
      <p className="center">
        <button type="button" className="btn btn-primary" onClick={toggleFullscreen}>
          {isFullscreen ? '✕ Keluar Layar Penuh' : '⛶ Layar Penuh'}
        </button>
      </p>

      {status === 'loading' && <LoadingSkeleton />}
      {catalogWarning && <p role="status">Sebagian katalog belum tersedia. Muat ulang untuk mencoba lagi.</p>}
      {status === 'error' && (
        <ErrorState message={errorMsg} onRetry={() => window.location.reload()} />
      )}

      <div className={`room3d-wrap walk-wrap${pseudoFull ? ' pseudo-fullscreen' : ''}`} ref={wrapRef}>
        <div ref={mountRef} className="room3d-canvas" />
      <div className="walk-hud">
        <button
          type="button"
          className="btn btn-primary"
          disabled={touring || status !== 'success'}
          onClick={() => {
            setTouring(true);
            apiRef.current?.startTour();
          }}
        >
          {touring ? 'Tur berjalan… (Esc untuk berhenti)' : '▶ Tur Perpustakaan'}
        </button>{' '}
        <button
          ref={deskButton}
          type="button"
          className="btn btn-ghost"
          onClick={() => openAdmin('upload')}
        >
          Meja Admin
        </button>{' '}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            setMutedState(next);
          }}
        >
          {muted ? '✕ Suara mati' : '♪ Suara hidup'}
        </button>{' '}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            const next = !night;
            setNight(next);
            apiRef.current?.setNight(next);
          }}
        >
          {night ? '☀ Mode Siang' : '☾ Mode Malam'}
        </button>{' '}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => apiRef.current?.sit()}
        >
          Duduk di Sudut Baca
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={toggleFullscreen}
        >
          {isFullscreen ? '✕ Keluar Penuh' : '⛶ Penuh'}
        </button>
      <form
        className="walk-hud-locate-inline"
        onSubmit={(e) => {
          e.preventDefault();
          const found = apiRef.current?.locateBook(locateQuery.trim());
          onToast(found !== null && found !== undefined
            ? 'Ikuti garis cahaya kuning ke bukunya '
            : 'Judul tidak ditemukan di rak, coba judul lain');
        }}
      >
        <input
          list="catalog-titles"
          value={locateQuery}
          onChange={(e) => setLocateQuery(e.target.value)}
          placeholder="Cari judul buku…"
          aria-label="Cari judul buku di rak"
        />
        <datalist id="catalog-titles">
          {catalogTitles.map((t) => <option key={t} value={t} />)}
        </datalist>
        <button type="submit" className="btn btn-primary">Tunjukkan</button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => { apiRef.current?.clearLocate(); setLocateQuery(''); }}
        >
          Hapus Penunjuk
        </button>
      </form>
      </div>


        {/* HUD: bidikan, lokasi, petunjuk interaksi */}
        <div className="walk-crosshair" aria-hidden="true" />
        <div className="walk-zone">{zone}{fps > 0 ? ` · ${fps} FPS` : ''}</div>
        {aimLabel && !selected && !adminOpen && (
          <div className="walk-aim">{aimLabel}</div>
        )}
        {/* Tombol jalan untuk layar sentuh */}
        <div className="walk-touch" aria-label="Tombol berjalan">
          <button type="button" data-move="left" aria-label="Menoleh kiri">⟲</button>
          <button type="button" data-move="forward" aria-label="Maju">↑</button>
          <button type="button" data-move="right" aria-label="Menoleh kanan">⟳</button>
          <button type="button" data-move="back" aria-label="Mundur">↓</button>
          <button
            type="button"
            className="walk-touch-e"
            onClick={() => apiRef.current?.interact()}
          >
            Ambil
          </button>
        </div>

        {selected && readerOpen && (
          <div ref={readerPanel} className="reader-panel" role="dialog" aria-label={`Membaca ${selected.title}`}>
            <button
              type="button"
              className="reader-close"
              aria-label="Tutup buku dan bawa bukunya"
              title="Tutup buku, bawa ke meja admin"
              onClick={() => setReaderOpen(false)}
            >
              ✕
            </button>
            <h2>{selected.title}</h2>
            <p className="reader-meta">
              {selected.authors.join(', ') || 'Penulis tidak diketahui'}
              {selected.year ? ` · ${selected.year}` : ''}
              {selected.shelfLabel ? ` · ${selected.shelfLabel}` : ''}
            </p>
            {/* Buku langsung terbuka; balik halamannya dengan tombol
                Sebelumnya/Berikutnya, klik buku untuk menutup-membuka. */}
            <Book3D
              onNeedLogin={() => { onToast?.('Batas 5 halaman pengunjung. Masuk atau daftar untuk lanjut membaca '); onNavigate?.('login'); }}
              key={selected.id}
              book={selected}
              description={selectedDesc}
              autoOpen
            />
            {!isFreeBook(selected) && (
              <p className="reader-paid-note">
                Buku berbayar ({formatRupiah(bookPrice(selected))}) — hanya bisa
                dibaca di perpustakaan, tidak bisa dibawa/dipinjam. Untuk memiliki,
                datang ke penjaga di Meja Admin dan beli di sana (khusus yang sudah
                punya akun).
              </p>
            )}
            <div className="book-actions reader-actions">
              {!isFreeBook(selected) ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    if (!user) {
                      onToast?.('Masuk atau daftar dulu untuk membeli ');
                      onNavigate?.('login');
                      return;
                    }
                    setReaderOpen(false);
                    openAdmin('beli');
                  }}
                >
                  Beli di Meja Admin
                </button>
              ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!!user && isBorrowed(selected.id)}
                onClick={() => {
                  // Pengunjung publik tidak bisa meminjam: masuk dulu.
                  if (!user) {
                    onToast('Masuk atau daftar dulu untuk meminjam ');
                    onNavigate?.('login');
                    return;
                  }
                  addBook(selected);
                  onToast(`“${selected.title}” masuk Daftar Pinjam`);
                }}
              >
                {user && isBorrowed(selected.id) ? 'Sudah di Daftar Pinjam ✓' : '+ Daftar Pinjam'}
              </button>
              )}
              {isFreeBook(selected) && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setReaderOpen(false)}
                >
                  Tutup & Bawa Buku
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  apiRef.current?.returnBook();
                  descriptions.current.cancel();
                  setSelected(null);
                  setReaderOpen(false);
                  setSelectedDesc(null);
                }}
              >
                Kembalikan ke Rak
              </button>
            </div>
          </div>
        )}

        {selected && !readerOpen && !adminOpen && (
          <div className="carry-chip">
            Membawa: <strong>{selected.title}</strong>
            <button type="button" className="link-btn" onClick={() => setReaderOpen(true)}>
              Buka lagi
            </button>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                apiRef.current?.returnBook();
                descriptions.current.cancel();
                setSelected(null);
                setSelectedDesc(null);
              }}
            >
              Kembalikan ke rak
            </button>
            {!nearAdmin && <span>· bawa ke Meja Admin untuk layanan</span>}
          </div>
        )}

        {nearAdmin && !floatDismissed && !adminOpen && !readerOpen && (
          <nav className="admin-float" aria-label="Layanan meja admin">
            <span className="admin-float-title">Meja Admin</span>
            <button type="button" onClick={() => openAdmin('upload')}>
              ↑ Terbitkan / Upload Buku
            </button>
            <button
              type="button"
              onClick={() => {
                if (!user) { openAdmin('pinjam'); return; }
                if (selected && !isBorrowed(selected.id)) addBook(selected);
                openAdmin('pinjam');
              }}
            >
              Pinjam Buku
            </button>
            <button type="button" onClick={() => openAdmin('denda')}>
              Rp Bayar Denda Keterlambatan
            </button>
            <button type="button" onClick={() => openAdmin('kembali')}>
              ↩ Balikin Buku
            </button>
            <button type="button" onClick={() => openAdmin('beli')}>
              Beli Buku
            </button>
          </nav>
        )}

        {adminOpen && (
          <div ref={servicePanel} className="admin-panel" role="dialog" aria-label="Meja admin perpustakaan">
            <div className="admin-head">
              <h2>Meja Admin / Sirkulasi</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setAdminOpen(false)}>
                ✕ Tutup
              </button>
            </div>
            <div className="admin-tabs" role="tablist">
              {[
                ['upload', '↑ Terbitkan / Upload'],
                ['pinjam', `Pinjam (${items.length})`],
                ['denda', 'Rp Bayar Denda'],
                ['kembali', `↩ Balikin (${loans.length})`],
                ['beli', 'Beli Buku'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={adminTab === key}
                  className={`chip ${adminTab === key ? 'chip-active' : ''}`}
                  onClick={() => setAdminTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {adminTab === 'upload' && (
              <form className="admin-form" onSubmit={handleUpload}>
                <label>
                  Judul buku
                  <input
                    value={uploadForm.title}
                    onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                    placeholder="Contoh: Belajar React untuk Pemula"
                  />
                </label>
                <label>
                  Penulis (pisahkan dengan koma)
                  <input
                    value={uploadForm.authors}
                    onChange={(e) => setUploadForm({ ...uploadForm, authors: e.target.value })}
                    placeholder="Contoh: Andi, Budi"
                  />
                </label>
                <label>
                  Tahun terbit
                  <input
                    value={uploadForm.year}
                    onChange={(e) => setUploadForm({ ...uploadForm, year: e.target.value })}
                    placeholder="2026"
                    inputMode="numeric"
                  />
                </label>
                <label>
                  Taruh di rak mana?
                  <select
                    value={uploadForm.shelf}
                    onChange={(e) => setUploadForm({ ...uploadForm, shelf: e.target.value })}
                  >
                    <option value="koleksi-baru">Rak Koleksi Baru (dekat pintu)</option>
                    <option value="programming">Blok A · Pemrograman</option>
                    <option value="science">Blok B · Sains</option>
                    <option value="history">Blok C · Sejarah</option>
                    <option value="fiction">Blok D · Fiksi</option>
                    <option value="umum">Blok Belakang · Koleksi Umum</option>
                    <option value="sastra">Blok Belakang · Sastra</option>
                  </select>
                </label>
                <button type="submit" className="btn btn-primary btn-large">
                  Terbitkan & Taruh di Rak Pilihan
                </button>
                {customBooks.length > 0 && (
                  <p className="book-meta">
                    Koleksi hasil upload: {customBooks.map((b) => b.title).join(' · ')}
                  </p>
                )}
              </form>
            )}

            {adminTab === 'pinjam' && (
              <form className="admin-form" onSubmit={handleBorrow}>
                {items.length === 0 ? (
                  <p>Daftar pinjam kosong. Berjalan ke rak, ambil buku, lalu tekan + Daftar Pinjam.</p>
                ) : (
                  <ul className="admin-list">
                    {items.map((b) => (
                      <li key={b.id}>
                        <span>{b.title}</span>
                        <button type="button" className="link-btn" onClick={() => removeBook(b.id)}>
                          hapus
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <label>
                  Nama peminjam
                  <input
                    value={borrowForm.nama}
                    onChange={(e) => setBorrowForm({ ...borrowForm, nama: e.target.value })}
                    placeholder="Nama sesuai KTM"
                  />
                </label>
                <label>
                  NIM
                  <input
                    value={borrowForm.nim}
                    onChange={(e) => setBorrowForm({ ...borrowForm, nim: e.target.value })}
                    placeholder="Contoh: 211011400123"
                    inputMode="numeric"
                  />
                </label>
                <button type="submit" className="btn btn-primary btn-large">
                  Proses Peminjaman (7 hari)
                </button>
              </form>
            )}

            {adminTab === 'denda' && (
              <div className="admin-form">
                {loans.filter((l) => loanFine(l) > 0).length === 0 ? (
                  <p>Tidak ada denda keterlambatan. Semua pinjaman tepat waktu ✓</p>
                ) : (
                  <ul className="admin-list">
                    {loans.filter((l) => loanFine(l) > 0).map((loan) => (
                      <li key={loan.id}>
                        <span>
                          <strong>{loan.books.map((b) => b.title).join(' · ')}</strong>
                          <br />
                          {loan.nama} ({loan.nim}) · denda{' '}
                          <strong>{formatRupiah(loanFine(loan))}</strong>
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setFineQris(loan)}
                        >
                          Bayar Denda
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="book-meta">Tarif denda Rp1.000 per hari keterlambatan.</p>
                {fineQris && <AppDialog label="Pembayaran denda QRIS" onClose={() => setFineQris(null)}>
                    <div className="qris-modal-card">
                      <p className="cart-total">{formatRupiah(loanFine(fineQris))}</p>
                      <img src="/qris-perpuskita.png" alt="QRIS PerpusKita" />
                      <div className="pay-loading" aria-label="Menunggu pembayaran" />
                      <p className="book-meta">Menunggu pembayaran…</p>
                      <button type="button" className="btn btn-ghost" onClick={() => setFineQris(null)}>Batal</button>
                    </div>
                  </AppDialog>}
              </div>
            )}

            {adminTab === 'beli' && (
              <div className="admin-form">
                {selected ? (
                  <>
                    <p>
                      Buku yang kamu bawa: <strong>{selected.title}</strong>
                      <br />
                      Harga: <strong>{formatRupiah(bookPrice(selected))}</strong>
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary btn-large"
                      disabled={inCart(selected.id)}
                      onClick={() => {
                        addToCart(selected);
                        successSound();
                        onToast(`“${selected.title}” masuk Keranjang`);
                      }}
                    >
                      {inCart(selected.id) ? 'Sudah di Keranjang ✓' : 'Masukkan ke Keranjang'}
                    </button>
                  </>
                ) : (
                  <p>
                    Ambil dulu satu buku dari rak dan bawa ke meja admin,
                    lalu buku itu bisa kamu beli di sini.
                  </p>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-large"
                  onClick={() => onNavigate?.('cart')}
                >
                  Lihat Tab Keranjang
                </button>
              </div>
            )}

            {adminTab === 'kembali' && (
              <div className="admin-form">
                {loans.length === 0 ? (
                  <p>Tidak ada pinjaman aktif.</p>
                ) : (
                  <ul className="admin-list">
                    {loans.map((loan) => (
                      <li key={loan.id}>
                        <span>
                          <strong>{loan.books.map((b) => b.title).join(' · ')}</strong>
                          <br />
                          {loan.nama} ({loan.nim}) · kembali{' '}
                          {new Date(loan.tanggalKembali).toLocaleDateString('id-ID')}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => {
                            returnLoan(loan.id);
                            successSound();
                            onToast('Buku diterima kembali oleh admin ✓');
                          }}
                        >
                          Terima Kembali
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <p className="center book-meta">
        Petunjuk: dekati meja admin di dekat pintu masuk lalu tekan E untuk membuka layanan
        upload, pinjam, dan pengembalian.
      </p>
    </main>
  );
}

// ------------------------------------------------------------
// initLibrary: membangun gedung perpustakaan 3D dan kendali
// berjalan orang pertama. Mengembalikan fungsi cleanup.
// ------------------------------------------------------------
export function initLibrary(container, aisleBooks, customBooks, cb, apiRef, { initialPose } = {}) {
  // Tampilkan error 3D di layar (bukan hanya console) supaya
  // kegagalan tidak lagi berupa kotak gelap tanpa penjelasan.
  const showError = (msg) => {
    let el = container.querySelector('.room3d-error');
    if (!el) {
      el = document.createElement('div');
      el.className = 'room3d-error';
      container.appendChild(el);
    }
    el.textContent = `Perpustakaan 3D error: ${msg}`;
  };
  const onWindowError = (e) => showError(e.message || 'error tidak dikenal');
  window.addEventListener('error', onWindowError);
  const width = container.clientWidth;
  const height = Math.max(460, Math.min(640, width * 0.66));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x241a10);
  scene.fog = new THREE.Fog(0x241a10, 34, 70);

  const camera = new THREE.PerspectiveCamera(80, width / height, 0.1, 120);
  const player = { pos: new THREE.Vector3(0, 1.65, 13.5), yaw: 0, pitch: 0 }; // menghadap lorong rak
  if (initialPose) {
    player.pos.set(...initialPose.position);
    player.yaw = initialPose.yaw;
    player.pitch = initialPose.pitch;
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  // Pixel ratio dibatasi 1.5: gambar tetap tajam, GPU jauh lebih ringan.
  let pixelRatio = Math.min(window.devicePixelRatio, 1.25);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Bayangan hampir statis: render ulang berkala saja, bukan tiap frame.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // Warna sinematik seperti foto ruangan asli
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.42;
  container.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showError('Konteks WebGL hilang, muat ulang halaman (F5)');
  });

  const ambient = new THREE.AmbientLight(0xffe9c4, 1.28);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.1);
  sun.position.set(10, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  scene.add(sun);
  const lamp = new THREE.PointLight(0xffc978, 55, 30, 1.9);
  lamp.position.set(0, 5.4, 0);
  scene.add(lamp);

  const wood = new THREE.MeshLambertMaterial({ color: 0x7c5630 });
  const woodDark = new THREE.MeshLambertMaterial({ color: 0x54381c });
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x4a3823 });
  const pagesMat = new THREE.MeshLambertMaterial({ color: 0xf5edd8 });
  const colliders = []; // {minX,maxX,minZ,maxZ}
  const bookMeshes = [];
  const textureLoader = new THREE.TextureLoader();
  textureLoader.setCrossOrigin('anonymous');

  function box(w, h, d, mat, x, y, z, parent = scene, collide = false) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    if (collide) {
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    }
    return m;
  }

  // Lantai, karpet tengah, langit-langit, dinding
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 38),
    new THREE.MeshLambertMaterial({ color: 0x8a6238 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const cornerRug = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 26),
    new THREE.MeshLambertMaterial({ color: 0x6d1a33 }),
  );
  cornerRug.rotation.x = -Math.PI / 2;
  cornerRug.position.set(0, 0.015, -1);
  cornerRug.receiveShadow = true;
  scene.add(cornerRug);
  box(34, 0.3, 38, woodDark, 0, 6.4, 0);
  // Balok kayu langit-langit + lampu gantung di lorong tengah
  for (let z = -14; z <= 14; z += 4) {
    box(30, 0.32, 0.4, woodDark, 0, 6.05, z);
  }
  [-10, -4, 2, 8].forEach((z) => {
    box(0.05, 1.1, 0.05, woodDark, 0, 5.7, z);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 0.5, 20, 1, true),
      new THREE.MeshLambertMaterial({ color: 0x155446, side: THREE.DoubleSide }),
    );
    shade.position.set(0, 5.05, z);
    scene.add(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe2a8 }),
    );
    bulb.position.set(0, 4.88, z);
    scene.add(bulb);
  });
  box(34, 6.4, 0.4, wallMat, 0, 3.2, -16);
  box(34, 6.4, 0.4, wallMat, 0, 3.2, 16);
  box(0.4, 6.4, 38, wallMat, -15, 3.2, 0);
  box(0.4, 6.4, 38, wallMat, 15, 3.2, 0);
  // Jendela bercahaya di dinding samping
  const windowMat = new THREE.MeshBasicMaterial({ color: 0xf7e3ae });
  // Kiri: galeri logo PerpusKita + foto tim berbingkai emas
  ['/dinding-logo.jpg', '/dinding-1.jpg', '/dinding-2.jpg', '/dinding-3.jpg']
    .forEach((url, i) => {
      const z = [-10, -3.5, 3.5, 10][i];
      const frame = box(0.09, 3.35, 2.55,
        new THREE.MeshLambertMaterial({ color: 0x8a6a2f }), -14.72, 3.6, z);
      frame.castShadow = false;
      const mat = new THREE.MeshBasicMaterial({ color: 0xf5edd8 });
      const art = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 3.15), mat);
      art.position.set(-14.66, 3.6, z);
      art.rotation.y = Math.PI / 2;
      scene.add(art);
      new THREE.TextureLoader().load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        mat.map = tex;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
      });
    });
  // Kanan: 4 panel putih jadi galeri lukisan berbingkai emas
  const paintings = [
    '/lukisan-mr-robot.jpg',
    '/lukisan-soekarno.jpg',
    '/lukisan-mona-lisa.jpg',
    '/lukisan-napoleon.jpg',
  ];
  paintings.forEach((url, i) => {
    const z = [-10, -3.5, 3.5, 10][i];
    const frame = box(0.09, 3.35, 2.55,
      new THREE.MeshLambertMaterial({ color: 0x8a6a2f }), 14.72, 3.6, z);
    frame.castShadow = false;
    const mat = new THREE.MeshBasicMaterial({ color: 0xf5edd8 });
    const art = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 3.15), mat);
    art.position.set(14.66, 3.6, z);
    art.rotation.y = -Math.PI / 2;
    scene.add(art);
    new THREE.TextureLoader().load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      mat.map = tex;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    });
  });

  // Papan nama teks (canvas texture)
  function sign(text, w = 4.6, h = 0.85, bg = '#3d2a14', fg = '#f2d492') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = fg;
    g.lineWidth = 5;
    g.strokeRect(8, 8, 496, 80);
    g.fillStyle = fg;
    // Ukuran huruf menyesuaikan panjang teks supaya tidak terpotong
    let fontSize = 42;
    g.font = `bold ${fontSize}px Georgia, serif`;
    while (g.measureText(text).width > 472 && fontSize > 14) {
      fontSize -= 2;
      g.font = `bold ${fontSize}px Georgia, serif`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 50);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
  }

  // Tekstur punggung buku: warna + judul vertikal
  function spineTexture(title, color) {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 192;
    const g = c.getContext('2d');
    g.fillStyle = color;
    g.fillRect(0, 0, 48, 192);
    g.fillStyle = 'rgba(232,201,122,0.95)';
    g.fillRect(4, 10, 40, 3);
    g.fillRect(4, 179, 40, 3);
    g.save();
    g.translate(30, 96);
    g.rotate(Math.PI / 2);
    g.fillStyle = '#fff8e7';
    g.font = 'bold 15px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const label = title.length > 34 ? `${title.slice(0, 33)}…` : title;
    g.fillText(label, 0, 0);
    g.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function makeBook(book, index, shelfLabel) {
    const color = SPINE_COLORS[index % SPINE_COLORS.length];
    const spineMat = new THREE.MeshLambertMaterial({
      map: spineTexture(book.title, color),
    });
    const coverMat = new THREE.MeshLambertMaterial({
      color: new THREE.Color(color),
    });
    // Sampul asli TIDAK dimuat untuk semua buku (berat) — hanya
    // saat buku itu diambil dari rak. Ini penghematan terbesar.
    const thickness = 0.16 + ((index * 13) % 8) * 0.022;
    const bookH = 0.92 + ((index * 29) % 8) * 0.05;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(thickness, bookH, 0.68),
      [pagesMat, spineMat, pagesMat, pagesMat, coverMat, spineMat],
    );
    mesh.castShadow = false; // buku tidak membuat bayangan: jauh lebih ringan
    mesh.receiveShadow = true;
    mesh.userData = { book: { ...book, shelfLabel }, home: null, target: null, bookH, coverMat, coverLoaded: false };
    bookMeshes.push(mesh);
    return mesh;
  }

  // Lemari rak panjang dua sisi di sepanjang lorong (sumbu Z)
  function longBookcase(x, zCenter, length, aisle) {
    const group = new THREE.Group();
    scene.add(group);
    const H = 4.75; // rak ditinggikan: 4 tingkat buku
    const D = 1.05; // rak dilebarkan (lebih dalam)
    box(D, H, 0.16, wood, x, H / 2, zCenter - length / 2, group);
    box(D, H, 0.16, wood, x, H / 2, zCenter + length / 2, group);
    box(D + 0.18, 0.2, length + 0.3, wood, x, H + 0.1, zCenter, group);
    box(0.1, H, length, woodDark, x, H / 2, zCenter, group);
    const shelfYs = [0.28, 1.38, 2.48, 3.58];
    shelfYs.forEach((y) => box(D, 0.12, length, wood, x, y, zCenter, group));
    colliders.push({
      minX: x - D / 2, maxX: x + D / 2,
      minZ: zCenter - length / 2, maxZ: zCenter + length / 2,
    });
    const signMesh = sign(aisle.label.toUpperCase(), 3.3, 0.6);
    signMesh.position.set(x, H + 0.52, zCenter + length / 2 + 0.1);
    group.add(signMesh);

    // Isi buku di kedua sisi rak
    if (!aisle.books.length) return;
    const perShelf = 12;
    let idx = 0;
    [-1, 1].forEach((side) => {
      shelfYs.forEach((shelfY, level) => {
        for (let i = 0; i < perShelf; i += 1) {
          const book = aisle.books[idx % aisle.books.length];
          const mesh = makeBook(
            book,
            idx + x * 10 + level,
            `Lorong ${aisle.label} · Tingkat ${level + 1}`,
          );
          const z = zCenter + (i - (perShelf - 1) / 2) * 0.52; // buku rapat, tidak berjauhan
          const depthJitter = ((idx * 17) % 5) * 0.018;
          mesh.position.set(x + side * (0.3 - depthJitter), shelfY + 0.06 + mesh.userData.bookH / 2, z);
          mesh.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
          if (idx % 11 === 5) mesh.rotation.x = 0.07; // sesekali buku miring bersandar
          mesh.userData.home = {
            pos: mesh.position.clone(),
            rotY: mesh.rotation.y,
          };
          group.add(mesh);
          idx += 1;
        }
      });
    });
  }

  const caseXs = [-10.5, -6.3, 6.3, 10.5];
  aisleBooks.forEach((aisle, i) => {
    longBookcase(caseXs[i], -3, 19, aisle);
  });
  // Dinding kehormatan: Garuda Pancasila di tengah, foto Presiden
  // di kiri dan Wakil Presiden di kanan (susunan resmi ruang publik),
  // kata sambutan di bawahnya. Ukuran sedang: jelas tapi tidak raksasa.
  function framedPhoto(url, w, h, x, y, z) {
    const frame = box(w + 0.16, h + 0.16, 0.07,
      new THREE.MeshLambertMaterial({ color: 0x8a6a2f }), x, y, z);
    frame.castShadow = false;
    const mat = new THREE.MeshBasicMaterial({ color: 0xf5edd8 });
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    photo.position.set(x, y, z - 0.045);
    photo.rotation.y = Math.PI; // menghadap ke dalam ruangan
    scene.add(photo);
    textureLoader.load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      mat.map = tex;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    });
    return photo;
  }
  // Di tembok kosong belakang pintu masuk: lapang, tidak tertutup
  // papan nama rak, terlihat jelas saat menoleh / berjalan keluar.
  // Susunan dari sudut pandang pengunjung yang menghadap tembok:
  // Garuda Pancasila paling atas di tengah, Presiden di kanan,
  // Wakil Presiden di kiri. (Sumbu X terbalik karena menghadap +Z.)
  framedPhoto('/garuda.jpg', 1.35, 1.35, 0, 5.32, 15.74);
  framedPhoto('/presiden.jpg', 1.15, 1.46, -2.3, 4.52, 15.74);
  framedPhoto('/wakil-presiden.jpg', 1.15, 1.46, 2.3, 4.52, 15.74);
  const welcomeSign = sign(
    'SELAMAT DATANG DI PERPUSKITA',
    9.4, 0.78, '#155446', '#ffffff',
  );
  welcomeSign.position.set(0, 3.28, 15.72);
  welcomeSign.rotation.y = Math.PI;
  scene.add(welcomeSign);

  // Rak dinding belakang (satu sisi menghadap pintu)
  longBookcase(-3.4, -13.4, 6.6, { ...aisleBooks[0], label: 'Koleksi Umum' });
  longBookcase(3.4, -13.4, 6.6, { ...aisleBooks[3], label: 'Sastra' });

  // Meja baca + kursi di lorong tengah
  [-7, -1, 5].forEach((z) => {
    box(2.6, 0.14, 1.3, wood, 0, 0.92, z, scene, true);
    [[-1.15, -0.5], [1.15, -0.5], [-1.15, 0.5], [1.15, 0.5]].forEach(([dx, dz]) =>
      box(0.12, 0.92, 0.12, woodDark, dx, 0.46, z + dz));
    [-1.9, 1.9].forEach((dx) => {
      box(0.55, 0.09, 0.55, wood, dx, 0.52, z, scene, true);
      box(0.55, 0.85, 0.09, wood, dx + Math.sign(dx) * 0.26, 0.95, z);
    });
    const lampBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }),
    );
    lampBall.position.set(0, 1.35, z);
    scene.add(lampBall);
  });

  // Area ADMIN di dekat pintu masuk (kanan) + rak Koleksi Baru (kiri)
  const adminDesk = box(3.6, 1.08, 1.15, wood, 8.6, 0.54, 12.6, scene, true);
  box(3.9, 0.12, 1.4, woodDark, 8.6, 1.14, 12.6);
  const adminSign = sign('ADMIN · SIRKULASI', 4.4, 0.8, '#155446', '#ffffff');
  adminSign.position.set(8.6, 3.1, 13.25);
  adminSign.rotation.y = Math.PI;
  scene.add(adminSign);
  const monitor = box(0.95, 0.62, 0.06,
    new THREE.MeshStandardMaterial({ color: 0x16202a, roughness: 0.35 }), 8.2, 1.62, 12.45);
  monitor.rotation.y = Math.PI;
  box(0.5, 0.36, 0.5, woodDark, 9.6, 1.38, 12.7); // kotak pengembalian
  const returnSign = sign('PENGEMBALIAN', 1.9, 0.42, '#7c1d38', '#ffffff');
  returnSign.position.set(9.6, 2.05, 12.42);
  returnSign.rotation.y = Math.PI;
  scene.add(returnSign);

  // Rak Koleksi Baru (hasil upload admin)
  box(4.4, 3.6, 0.16, wood, -8.6, 1.8, 15.55, scene, false);
  [0.3, 1.25, 2.2, 3.15].forEach((y) => box(4.4, 0.12, 0.85, wood, -8.6, y, 15.2));
  box(0.16, 3.6, 0.85, wood, -10.8, 1.8, 15.2);
  box(0.16, 3.6, 0.85, wood, -6.4, 1.8, 15.2);
  colliders.push({ minX: -10.9, maxX: -6.3, minZ: 14.7, maxZ: 15.65 });
  const newSign = sign('KOLEKSI BARU', 3.6, 0.62, '#1d6f5c', '#ffffff');
  newSign.position.set(-8.6, 3.95, 14.72);
  newSign.rotation.y = Math.PI;
  scene.add(newSign);

  // Slot buku upload per rak: tiap rak punya penghitung sendiri,
  // buku baru ditaruh berurutan di ujung depan rak pilihan admin.
  const shelfSlots = {};
  const SHELF_SPOTS = {
    'koleksi-baru': { label: 'Rak Koleksi Baru' },
    programming: { label: 'Blok A · Pemrograman', x: -10.5, side: 1 },
    science: { label: 'Blok B · Sains', x: -6.3, side: 1 },
    history: { label: 'Blok C · Sejarah', x: 6.3, side: -1 },
    fiction: { label: 'Blok D · Fiksi', x: 10.5, side: -1 },
    umum: { label: 'Rak Koleksi Umum', x: -3.4, side: 1, back: true },
    sastra: { label: 'Rak Sastra', x: 3.4, side: -1, back: true },
  };
  function placeCustomBook(book) {
    const shelfKey = SHELF_SPOTS[book.shelf] ? book.shelf : 'koleksi-baru';
    const spot = SHELF_SPOTS[shelfKey];
    const slot = shelfSlots[shelfKey] || 0;
    shelfSlots[shelfKey] = slot + 1;
    const mesh = makeBook(book, 40 + slot, spot.label);
    if (shelfKey === 'koleksi-baru') {
      const perRow = 11;
      const row = Math.floor(slot / perRow) % 4;
      const col = slot % perRow;
      const shelfY = [0.3, 1.25, 2.2, 3.15][row];
      mesh.position.set(-10.3 + col * 0.34, shelfY + 0.06 + mesh.userData.bookH / 2, 15.17);
      mesh.rotation.y = Math.PI;
    } else {
      const shelfYs = [0.28, 1.38, 2.48, 3.58];
      const level = Math.floor(slot / 6) % 4;
      const col = slot % 6;
      const zStart = spot.back ? -11.2 : 4.3;
      mesh.position.set(
        spot.x + spot.side * 0.3,
        shelfYs[level] + 0.06 + mesh.userData.bookH / 2,
        zStart - col * 0.36,
      );
      mesh.rotation.y = spot.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    mesh.userData.home = { pos: mesh.position.clone(), rotY: mesh.rotation.y };
    scene.add(mesh);
  }
  customBooks.forEach(placeCustomBook);

  // Pohon kecil hiasan di setiap sudut ruangan
  function cornerTree(x, z) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.26, 0.55, 12),
      new THREE.MeshLambertMaterial({ color: 0xa0522d }),
    );
    pot.position.set(x, 0.28, z);
    scene.add(pot);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 0.9, 8),
      new THREE.MeshLambertMaterial({ color: 0x5b3a1e }),
    );
    trunk.position.set(x, 0.95, z);
    scene.add(trunk);
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x2e7d32 });
    [[0, 1.75, 0, 0.62], [-0.38, 1.45, 0.12, 0.44], [0.38, 1.5, -0.1, 0.46]]
      .forEach(([dx, dy, dz, r]) => {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), leafMat);
        ball.position.set(x + dx, dy, z + dz);
        scene.add(ball);
      });
    colliders.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
  }
  cornerTree(-13.6, -14.6); cornerTree(13.6, -14.6);
  cornerTree(-13.6, 14.6); cornerTree(13.6, 14.6);

  // ---------- NPC petugas + pengunjung ----------
  function makePerson(shirt, pants, skin = 0xe8b88a) {
    const g = new THREE.Group();
    const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
    const legL = box(0.17, 0.78, 0.2, mat(pants), -0.12, 0.39, 0, g);
    const legR = box(0.17, 0.78, 0.2, mat(pants), 0.12, 0.39, 0, g);
    box(0.52, 0.72, 0.3, mat(shirt), 0, 1.14, 0, g);
    const armL = box(0.13, 0.62, 0.15, mat(shirt), -0.34, 1.16, 0, g);
    const armR = box(0.13, 0.62, 0.15, mat(shirt), 0.34, 1.16, 0, g);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), mat(skin));
    head.position.y = 1.72;
    g.add(head);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4),
      mat(0x241a12),
    );
    hair.position.y = 1.75;
    g.add(hair);
    g.userData = { head, armL, armR, legL, legR };
    scene.add(g);
    return g;
  }
  const librarian = makePerson(0x155446, 0x2b2b33);
  librarian.position.set(8.6, 0, 13.75);
  librarian.rotation.y = Math.PI;
  // Pembaca yang duduk membaca di meja belajar tengah
  function makeReader(x, z, rotY, shirt, bookColor) {
    const g = new THREE.Group();
    const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
    box(0.5, 0.68, 0.3, mat(shirt), 0, 0.95, 0, g); // badan
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), mat(0xe8b88a));
    head.position.set(0, 1.5, 0.05);
    head.rotation.x = 0.38; // menunduk membaca
    g.add(head);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4),
      mat(0x241a12),
    );
    hair.position.set(0, 1.53, 0.03);
    hair.rotation.x = 0.38;
    g.add(hair);
    // Kaki menekuk di bawah meja
    box(0.16, 0.16, 0.52, mat(0x2b2b33), -0.13, 0.52, 0.28, g);
    box(0.16, 0.16, 0.52, mat(0x2b2b33), 0.13, 0.52, 0.28, g);
    box(0.15, 0.5, 0.16, mat(0x2b2b33), -0.13, 0.26, 0.5, g);
    box(0.15, 0.5, 0.16, mat(0x2b2b33), 0.13, 0.26, 0.5, g);
    // Lengan memegang buku terbuka di atas meja
    const armL = box(0.12, 0.12, 0.52, mat(shirt), -0.3, 1.02, 0.3, g);
    const armR = box(0.12, 0.12, 0.52, mat(shirt), 0.3, 1.02, 0.3, g);
    armL.rotation.x = -0.25; armR.rotation.x = -0.25;
    const pageMat = new THREE.MeshBasicMaterial({ color: 0xf7f1de, side: THREE.DoubleSide });
    const coverMat = new THREE.MeshLambertMaterial({ color: bookColor, side: THREE.DoubleSide });
    [-1, 1].forEach((side) => {
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46), pageMat);
      page.position.set(side * 0.16, 1.06, 0.58);
      page.rotation.set(-0.9, side * 0.32, 0);
      g.add(page);
      const cover = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.48), coverMat);
      cover.position.set(side * 0.16, 1.045, 0.575);
      cover.rotation.set(-0.9, side * 0.32, 0);
      g.add(cover);
    });
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    return g;
  }
  const readers = [
    makeReader(-1.9, -7, Math.PI / 2, 0x274690, 0xb3261e),
    makeReader(1.9, -1, -Math.PI / 2, 0xc46a1b, 0x155446),
    makeReader(-1.9, 5, Math.PI / 2, 0x7b4b94, 0x274690),
    makeReader(1.9, 5, -Math.PI / 2, 0x0f766e, 0xc46a1b),
  ];

  const visitor = makePerson(0xb3261e, 0x274690);
  visitor.position.set(-8.4, 0, 6);
  let visitorDir = -1;

  // ---------- Sudut baca santai dekat galeri lukisan ----------
  const sofaRug = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 24),
    new THREE.MeshLambertMaterial({ color: 0x7c1d38 }),
  );
  sofaRug.rotation.x = -Math.PI / 2;
  sofaRug.position.set(12.3, 0.02, 0);
  scene.add(sofaRug);
  const sofaMat = new THREE.MeshLambertMaterial({ color: 0x2f5d50 });
  box(1.05, 0.5, 2.6, sofaMat, 13.15, 0.42, 0, scene, true);
  box(0.28, 1.05, 2.6, sofaMat, 13.62, 0.72, 0);
  box(1.05, 0.72, 0.26, sofaMat, 13.15, 0.6, -1.32);
  box(1.05, 0.72, 0.26, sofaMat, 13.15, 0.6, 1.32);
  colliders.push({ minX: 12.55, maxX: 13.85, minZ: -1.5, maxZ: 1.5 });
  box(0.07, 1.55, 0.07, woodDark, 13.7, 0.78, -2.1);
  const shadeBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd98a }),
  );
  shadeBall.position.set(13.7, 1.68, -2.1);
  scene.add(shadeBall);


  // ---------- Jam dinding waktu nyata + papan pengumuman ----------
  const clockGroup = new THREE.Group();
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.09, 28),
    new THREE.MeshBasicMaterial({ color: 0xf7f1de }),
  );
  clockFace.rotation.x = Math.PI / 2;
  clockGroup.add(clockFace);
  const handMat = new THREE.MeshBasicMaterial({ color: 0x241a12 });
  const hourHand = box(0.06, 0.34, 0.03, handMat, 0, 0.14, 0.06, clockGroup);
  const minuteHand = box(0.045, 0.5, 0.03, handMat, 0, 0.2, 0.07, clockGroup);
  const hourPivot = new THREE.Group(); hourPivot.add(hourHand); clockGroup.add(hourPivot);
  const minutePivot = new THREE.Group(); minutePivot.add(minuteHand); clockGroup.add(minutePivot);
  clockGroup.position.set(0, 5.35, -15.72);
  scene.add(clockGroup);

  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512; boardCanvas.height = 320;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  function drawBoard(lines) {
    const g = boardCanvas.getContext('2d');
    g.fillStyle = '#17352b'; g.fillRect(0, 0, 512, 320);
    g.strokeStyle = '#d9b45b'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 300);
    g.fillStyle = '#f2d492'; g.textAlign = 'center';
    g.font = 'bold 34px Georgia, serif';
    g.fillText('PENGUMUMAN', 256, 58);
    g.fillStyle = '#ffffff'; g.font = '26px Georgia, serif';
    lines.slice(0, 5).forEach((line, i) => {
      g.fillText(line.slice(0, 34), 256, 118 + i * 42);
    });
    boardTex.needsUpdate = true;
  }
  drawBoard(['Selamat datang di', 'PerpusKita', 'Jam buka 08.00 - 21.00']);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 1.56),
    new THREE.MeshBasicMaterial({ map: boardTex }),
  );
  board.position.set(-2.75, 1.95, 15.74);
  board.rotation.y = Math.PI;
  scene.add(board);
  // Peta perpustakaan di samping mading, di bawah papan sambutan
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 512; mapCanvas.height = 320;
  {
    const g = mapCanvas.getContext('2d');
    g.fillStyle = '#f7f1de'; g.fillRect(0, 0, 512, 320);
    g.strokeStyle = '#8a6a2f'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 300);
    g.fillStyle = '#17352b'; g.textAlign = 'center';
    g.font = 'bold 30px Georgia, serif';
    g.fillText('PETA PERPUSTAKAAN', 256, 48);
    const sx = (x) => 256 + x * 14.5;
    const sz = (z) => 185 + z * 8.6;
    g.fillStyle = '#b07a3f';
    [-10.5, -6.3, 6.3, 10.5].forEach((x) => g.fillRect(sx(x) - 8, sz(-12.5), 16, 19 * 8.6));
    g.fillStyle = '#d9b45b';
    g.fillRect(sx(6.8), sz(11.9), 3.6 * 14.5, 12);
    g.fillStyle = '#17352b'; g.font = 'bold 19px Georgia, serif';
    g.fillText('PEMROGRAMAN', sx(-8.4), sz(-13.6));
    g.fillText('FIKSI', sx(8.4), sz(-13.6));
    g.fillText('MEJA ADMIN', sx(8.6), sz(14.6));
    g.fillText('PINTU MASUK', sx(0), sz(14.6));
    g.fillStyle = '#b3261e';
    g.beginPath(); g.arc(sx(0), sz(13.5), 8, 0, Math.PI * 2); g.fill();
  }
  const mapTex = new THREE.CanvasTexture(mapCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  const mapBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 1.56),
    new THREE.MeshBasicMaterial({ map: mapTex }),
  );
  mapBoard.position.set(2.75, 1.95, 15.74);
  mapBoard.rotation.y = Math.PI;
  scene.add(mapBoard);

  // ---------- Penunjuk lokasi buku: garis cahaya + penanda ----------
  const guideMat = new THREE.LineBasicMaterial({ color: 0xffd24a });
  const guideGeo = new THREE.BufferGeometry().setFromPoints(
    [new THREE.Vector3(), new THREE.Vector3()],
  );
  const guideLine = new THREE.Line(guideGeo, guideMat);
  guideLine.visible = false;
  scene.add(guideLine);
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.55, 12),
    new THREE.MeshBasicMaterial({ color: 0xffd24a }),
  );
  marker.rotation.x = Math.PI;
  marker.visible = false;
  scene.add(marker);
  let locateTarget = null;

  // ---------- Kendali berjalan ----------
  const keys = {};
  let flying = null;
  let tour = null;
  const raycaster = new THREE.Raycaster();
  raycaster.far = 4.2;

  function sendHome(mesh) {
    mesh.userData.target = {
      pos: mesh.userData.home.pos.clone(),
      rotY: mesh.userData.home.rotY,
      scale: 1,
    };
  }
  function takeBook(mesh) {
    bookPullSound();
    if (!mesh.userData.coverLoaded) {
      mesh.userData.coverLoaded = true;
      const url = coverUrl(mesh.userData.book.coverId, 'M');
      if (url) {
        textureLoader.load(url, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          mesh.userData.coverMat.map = tex;
          mesh.userData.coverMat.color.set(0xffffff);
          mesh.userData.coverMat.needsUpdate = true;
        });
      }
    }
    if (flying && flying !== mesh) sendHome(flying);
    flying = mesh;
    const front = new THREE.Vector3(0.42, -0.34, -1.3)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    mesh.userData.target = { pos: front, rotY: player.yaw + Math.PI, scale: 0.85 };
    cb.onSelect(mesh.userData.book);
  }
  const centerVec = new THREE.Vector2(0, 0);
  function aimedObject() {
    raycaster.setFromCamera(centerVec, camera);
    // Saring dulu buku dalam radius 5m — raycast ke ratusan buku
    // setiap frame adalah penyebab patah-patah yang tersembunyi.
    const near = bookMeshes.filter(
      (m) => m.position.distanceToSquared(player.pos) < 25,
    );
    near.push(adminDesk);
    const hits = raycaster.intersectObjects(near);
    return hits[0]?.object || null;
  }
  function interact() {
    const obj = aimedObject();
    if (!obj) return;
    if (obj === adminDesk) {
      cb.onAdmin();
      return;
    }
    takeBook(obj);
  }

  apiRef.current = {
    interact,
    returnBook() {
      if (flying) {
        flying.visible = true;
        sendHome(flying);
      }
      flying = null;
    },
    setCarriedVisible(visible) {
      if (flying) flying.visible = visible;
    },
    addCustomBook: placeCustomBook,
    setNight(night) {
      ambient.intensity = night ? 0.32 : 1.28;
      ambient.color.set(night ? 0x8fa3cc : 0xffe9c4);
      sun.intensity = night ? 0.18 : 1.1;
      lamp.intensity = night ? 85 : 55;
      windowMat.color.set(night ? 0x22345e : 0xf7e3ae);
      scene.background.set(night ? 0x0d1220 : 0x241a10);
      scene.fog.color.set(night ? 0x0d1220 : 0x241a10);
    },
    locateBook(title) {
      // Cocokkan longgar: abaikan tanda baca/aksen dan terima
      // potongan judul, jadi "harry" menemukan judul lengkapnya.
      const norm = (s) => String(s)
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const query = norm(title);
      const mesh = query && bookMeshes.find(
        (m) => norm(m.userData.book.title).includes(query),
      );
      locateTarget = mesh || null;
      guideLine.visible = Boolean(mesh);
      marker.visible = Boolean(mesh);
      return mesh ? mesh.userData.shelfLabel || '' : null;
    },
    clearLocate() {
      locateTarget = null;
      guideLine.visible = false;
      marker.visible = false;
    },
    sit() {
      player.pos.set(12.95, 1.18, 0);
      player.yaw = Math.PI / 2;
      player.pitch = -0.04;
    },
    setBoard: drawBoard,
    startTour() {
      const waypoints = [
        { pos: new THREE.Vector3(0, 1.65, 13.5), yaw: 0 },
        { pos: new THREE.Vector3(-8.4, 1.65, 7), yaw: Math.PI },
        { pos: new THREE.Vector3(-8.4, 1.65, -9), yaw: Math.PI },
        { pos: new THREE.Vector3(0, 1.65, -11), yaw: Math.PI / 2 },
        { pos: new THREE.Vector3(8.4, 1.65, -9), yaw: 0 },
        { pos: new THREE.Vector3(8.4, 1.65, 8), yaw: 0 },
        { pos: new THREE.Vector3(0, 1.65, 13.5), yaw: 0 },
      ];
      tour = { waypoints, index: 0 };
    },
  };

  function onKeyDown(e) {
    const target = e.target;
    if (target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select, button, [role="button"]'))) {
      if (e.key === 'Escape' && tour) {
        tour = null;
        cb.onTourEnd();
      }
      return;
    }
    keys[e.key.toLowerCase()] = true;
    if (e.key === 'Escape' && tour) {
      tour = null;
      cb.onTourEnd();
    }
    if ((e.key.toLowerCase() === 'e' || e.key === 'Enter') && !tour) interact();
    if (e.key.startsWith('Arrow')) e.preventDefault();
  }
  function onKeyUp(e) {
    keys[e.key.toLowerCase()] = false;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Seret mouse / sentuh untuk melihat sekeliling; klik untuk ambil
  let dragging = null;
  function onPointerDown(e) {
    dragging = { x: e.clientX, y: e.clientY, moved: 0 };
  }
  function onPointerMove(e) {
    if (!dragging) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    dragging.moved += Math.abs(dx) + Math.abs(dy);
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    player.yaw -= dx * 0.0042;
    player.pitch = THREE.MathUtils.clamp(player.pitch - dy * 0.0035, -1.1, 1.1);
  }
  function onPointerUp() {
    if (dragging && dragging.moved < 6 && !tour) interact();
    dragging = null;
  }
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  // Tombol sentuh berjalan
  const touchButtons = container.parentElement?.querySelectorAll('[data-move]') || [];
  const touchState = {};
  const touchHandlers = [];
  touchButtons.forEach((btn) => {
    const dir = btn.getAttribute('data-move');
    const on = (e) => {
      e.preventDefault();
      touchState[dir] = true;
    };
    const off = () => {
      touchState[dir] = false;
    };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
    touchHandlers.push([btn, on, off]);
  });
  function clearMovement() {
    Object.keys(keys).forEach(key => { keys[key] = false; });
    Object.keys(touchState).forEach(key => { touchState[key] = false; });
    dragging = null;
  }
  window.addEventListener('blur', clearMovement);

  function onResize() {
    const w = container.clientWidth;
    const h = container.clientHeight || Math.max(460, Math.min(640, w * 0.66));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);
  // Canvas mengikuti ukuran wadahnya: layar penuh, rotasi HP,
  // dan perubahan lebar jendela semuanya responsif.
  const resizeObserver = new ResizeObserver(onResize);
  resizeObserver.observe(container);
  onResize();

  function collide(pos) {
    const r = 0.45;
    pos.x = THREE.MathUtils.clamp(pos.x, -14.2, 14.2);
    pos.z = THREE.MathUtils.clamp(pos.z, -15.2, 15.2);
    colliders.forEach((c) => {
      if (pos.x > c.minX - r && pos.x < c.maxX + r && pos.z > c.minZ - r && pos.z < c.maxZ + r) {
        const pushLeft = Math.abs(pos.x - (c.minX - r));
        const pushRight = Math.abs(pos.x - (c.maxX + r));
        const pushBack = Math.abs(pos.z - (c.minZ - r));
        const pushFront = Math.abs(pos.z - (c.maxZ + r));
        const min = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (min === pushLeft) pos.x = c.minX - r;
        else if (min === pushRight) pos.x = c.maxX + r;
        else if (min === pushBack) pos.z = c.minZ - r;
        else pos.z = c.maxZ + r;
      }
    });
  }

  function zoneName() {
    const { x, z } = player.pos;
    if (z > 10.5) return x > 4 ? 'Meja Admin / Sirkulasi' : x < -4 ? 'Rak Koleksi Baru' : 'Pintu Masuk';
    if (x < -8.4) return 'Blok A · Pemrograman';
    if (x < -3.5) return 'Blok B · Sains';
    if (x > 8.4) return 'Blok D · Fiksi';
    if (x > 3.5) return 'Blok C · Sejarah';
    return z < -10 ? 'Blok Belakang · Koleksi Umum & Sastra' : 'Ruang Baca Tengah';
  }

  let raf = 0;
  let lastFrame = performance.now();
  let elapsed = 0;
  let lastZone = '';
  let lastAim = '';
  let lastNearAdmin = false;
  const velocity = new THREE.Vector3();
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpMove = new THREE.Vector3();
  let bobPhase = 0;
  let frameCount = 0;
  let fpsTime = 0;
  let fpsFrames = 0;
  let qualityCooldown = 0;
  function animate() {
    raf = requestAnimationFrame(animate);
    const frameTime = performance.now();
    const delta = (frameTime - lastFrame) / 1000;
    lastFrame = frameTime;
    elapsed += delta;
    const dt = Math.min(delta, 0.05);
    const t = elapsed;

    if (tour) {
      const wp = tour.waypoints[tour.index];
      player.pos.lerp(wp.pos, 0.016);
      let dyaw = wp.yaw - player.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      player.yaw += dyaw * 0.03;
      player.pitch += (0 - player.pitch) * 0.03;
      if (player.pos.distanceTo(wp.pos) < 0.35) {
        tour.index += 1;
        if (tour.index >= tour.waypoints.length) {
          tour = null;
          cb.onTourEnd();
        }
      }
    } else {
      const running = Boolean(keys.shift);
      const speed = running ? 6.4 : 3.2;
      tmpForward.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      tmpRight.set(-tmpForward.z, 0, tmpForward.x);
      tmpMove.set(0, 0, 0);
      if (keys.w || keys.arrowup || touchState.forward) tmpMove.add(tmpForward);
      if (keys.s || keys.arrowdown || touchState.back) tmpMove.sub(tmpForward);
      if (keys.a) tmpMove.sub(tmpRight);
      if (keys.d) tmpMove.add(tmpRight);
      if (keys.arrowleft || touchState.left) player.yaw += 2.0 * dt;
      if (keys.arrowright || touchState.right) player.yaw -= 2.0 * dt;
      if (keys.q) player.yaw += 2.0 * dt;
      if (tmpMove.lengthSq() > 0) tmpMove.normalize().multiplyScalar(speed);
      // Akselerasi & pengereman halus: kecepatan mengejar target,
      // tidak lagi berhenti/mulai secara patah-patah.
      const accel = 1 - Math.exp(-10 * dt);
      velocity.lerp(tmpMove, accel);
      if (velocity.lengthSq() > 0.0004) {
        player.pos.addScaledVector(velocity, dt);
        collide(player.pos);
      }
      // Goyangan kepala halus saat berjalan + FOV melebar saat berlari
      const speedNow = velocity.length();
      bobPhase += dt * (4 + speedNow * 1.6);
      const bob = Math.min(speedNow / 3.2, 1.6) * 0.028;
      camera.position.set(
        player.pos.x,
        player.pos.y + Math.sin(bobPhase) * bob,
        player.pos.z,
      );
      const targetFov = running && speedNow > 3.6 ? 86 : 80;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }
    }

    if (tour) camera.position.copy(player.pos);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;

    // Buku terbang halus
    bookMeshes.forEach((mesh) => {
      const target = mesh.userData.target;
      if (!target) return;
      if (mesh === flying) {
        target.pos = new THREE.Vector3(0.42, -0.34, -1.3)
          .applyQuaternion(camera.quaternion)
          .add(camera.position);
        target.rotY = player.yaw + Math.PI;
      }
      mesh.position.lerp(target.pos, 0.09);
      let dr = target.rotY - mesh.rotation.y;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      mesh.rotation.y += dr * 0.09;
      const s = mesh.scale.x + (target.scale - mesh.scale.x) * 0.09;
      mesh.scale.setScalar(s);
      if (mesh !== flying && mesh.position.distanceTo(target.pos) < 0.012) {
        mesh.userData.target = null;
      }
    });

    // NPC: petugas menoleh ke pemain, pengunjung berjalan di lorong
    librarian.userData.head.lookAt(player.pos.x, 1.72, player.pos.z);
    librarian.position.y = Math.sin(t * 1.6) * 0.015;
    readers.forEach((r, i) => {
      r.position.y = Math.sin(t * 1.1 + i * 1.7) * 0.012;
      r.rotation.y += Math.sin(t * 0.5 + i * 2.3) * 0.00012;
    });
    visitor.position.z += visitorDir * dt * 1.15;
    if (visitor.position.z < -9.5) visitorDir = 1;
    if (visitor.position.z > 7.5) visitorDir = -1;
    visitor.rotation.y = visitorDir < 0 ? Math.PI : 0;
    const swing = Math.sin(t * 5.2) * 0.45;
    visitor.userData.armL.rotation.x = swing;
    visitor.userData.armR.rotation.x = -swing;
    visitor.userData.legL.rotation.x = -swing * 0.8;
    visitor.userData.legR.rotation.x = swing * 0.8;
    // Jam dinding waktu nyata
    const now = new Date();
    hourPivot.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) * Math.PI / 6;
    minutePivot.rotation.z = -(now.getMinutes() + now.getSeconds() / 60) * Math.PI / 30;
    // Penunjuk buku mengikuti pemain
    if (locateTarget) {
      const pts = guideGeo.attributes.position;
      pts.setXYZ(0, player.pos.x, 0.06, player.pos.z);
      pts.setXYZ(1, locateTarget.position.x, 0.06, locateTarget.position.z);
      pts.needsUpdate = true;
      marker.position.set(
        locateTarget.position.x,
        locateTarget.position.y + 0.85 + Math.sin(t * 3.2) * 0.12,
        locateTarget.position.z,
      );
    }
    // Posisi untuk HUD
    if (frameCount % 12 === 0) {
      cb.onPos?.({ x: player.pos.x, z: player.pos.z, yaw: player.yaw });
    }

    // Kualitas adaptif: turunkan resolusi bila FPS rendah,
    // naikkan lagi bila sudah lancar. Target: tidak patah-patah.
    frameCount += 1;
    fpsFrames += 1;
    fpsTime += dt;
    if (frameCount % 45 === 0) renderer.shadowMap.needsUpdate = true;
    if (fpsTime >= 1) {
      const currentFps = Math.round(fpsFrames / fpsTime);
      cb.onFps?.(currentFps);
      fpsFrames = 0;
      fpsTime = 0;
      qualityCooldown -= 1;
      if (qualityCooldown <= 0) {
        if (currentFps < 42 && pixelRatio > 0.75) {
          pixelRatio = Math.max(0.75, pixelRatio - 0.25);
          if (currentFps < 30) renderer.shadowMap.enabled = false;
          renderer.setPixelRatio(pixelRatio);
          onResize();
          qualityCooldown = 3;
        } else if (currentFps > 57 && pixelRatio < Math.min(window.devicePixelRatio, 1.25)) {
          pixelRatio = Math.min(Math.min(window.devicePixelRatio, 1.25), pixelRatio + 0.25);
          renderer.setPixelRatio(pixelRatio);
          onResize();
          qualityCooldown = 3;
        }
      }
    }

    // Petunjuk bidikan + nama zona (cek bidikan tiap 3 frame saja)
    const aimed = tour || frameCount % 3 !== 0 ? null : aimedObject();
    if (frameCount % 3 === 0) {
    const aimText = !aimed
      ? ''
      : aimed === adminDesk
        ? 'Meja Admin — klik / tekan E untuk layanan'
        : `${aimed.userData.book.title} — klik / tekan E untuk mengambil`;
    if (aimText !== lastAim) {
      lastAim = aimText;
      cb.onAim(aimText);
    }
    }
    const z = zoneName();
    if (z !== lastZone) {
      lastZone = z;
      cb.onZone(z);
    }
    const near = Math.hypot(player.pos.x - 8.6, player.pos.z - 12.6) < 4.4;
    if (near !== lastNearAdmin) {
      lastNearAdmin = near;
      cb.onNearAdmin?.(near);
    }

    renderer.render(scene, camera);
  }
  animate();

  return () => {
    window.removeEventListener('error', onWindowError);
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', clearMovement);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('resize', onResize);
    resizeObserver.disconnect();
    touchHandlers.forEach(([btn, on, off]) => {
      btn.removeEventListener('pointerdown', on);
      btn.removeEventListener('pointerup', off);
      btn.removeEventListener('pointerleave', off);
      btn.removeEventListener('pointercancel', off);
    });
    renderer.dispose();
    container.removeChild(renderer.domElement);
    scene.traverse((obj) => {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        m?.map?.dispose();
        m?.dispose();
      });
    });
  };
}
