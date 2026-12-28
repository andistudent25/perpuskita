// ============================================================
// pages/StatsPage.jsx — statistik koleksi perpustakaan.
// Satu sumber hitung: enam subjek Open Library (24 buku per
// subjek, cara ambil sama dengan halaman Produk) + buku koleksi
// kampus yang terbit (posted) di database, didedupe judul+penulis.
// Total, per kategori, sampul, dekade, dan penulis semuanya dari
// daftar yang sama. Tanpa peringkat pembaca karangan: peminjaman
// anggota lain tidak dapat dibaca publik (privasi/RLS).
// ============================================================
import { useEffect, useState } from 'react';
import { ErrorState, LoadingSkeleton } from '../components/StatusViews.jsx';
import {
  CATALOG_CATEGORIES, categoryTableRows, fetchSharedCatalog,
  incompleteSubjects,
} from '../services/catalog.js';
import { saneYear } from '../services/pricing.js';

const CATEGORIES = CATALOG_CATEGORIES;

function Bar({ label, value, max, suffix = '' }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="stat-bar-row">
      <span className="stat-bar-label">{label}</span>
      <span className="stat-bar-track">
        <span className="stat-bar-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="stat-bar-value">{value}{suffix ? ` ${String(suffix).trim()}` : ''}</span>
    </div>
  );
}

export default function StatsPage() {
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [stats, setStats] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [unavailable, setUnavailable] = useState([]);
  const [incomplete, setIncomplete] = useState([]);
  const [dbUnavailable, setDbUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    (async () => {
      try {
        // Satu pengambilan + hitungan bersama dengan admin
        // (services/catalog.js): total tidak beda antarhalaman.
        const shared = await fetchSharedCatalog({ force: attempt > 0 });
        if (cancelled) return;
        const { results, posted, overrides, counts } = shared;
        setDbUnavailable(shared.dbUnavailable);
        setUnavailable(shared.unavailable);
        setIncomplete(shared.incomplete?.length
          ? shared.incomplete
          : incompleteSubjects(shared.results, shared.counts));

        if (!results.length && !posted.length) {
          throw new Error('Statistik katalog belum tersedia. Periksa koneksi lalu coba lagi.');
        }

        const catalog = counts.catalog;
        // Urutan sama dengan chip Produk + tabel Kategori admin:
        // subjek katalog, Koleksi Umum, kategori lain berbuku.
        const perCategory = categoryTableRows(
          counts, CATEGORIES.map((c) => c.label), [],
        ).filter((row) => row.value > 0);

        const decades = {};
        const authors = {};
        let withoutValidYear = 0;
        catalog.forEach((book) => {
          const year = saneYear(book.year);
          if (!year) {
            // Tahun kosong/ngawur tidak masuk grafik dekade.
            withoutValidYear += 1;
          } else {
            const label = year < 1950 ? 'Sebelum 1950' : `${Math.floor(year / 10) * 10}-an`;
            decades[label] = (decades[label] || 0) + 1;
          }
          (book.authors || []).forEach((author) => {
            if (author) authors[author] = (authors[author] || 0) + 1;
          });
        });

        setStats({
          total: counts.total,
          perCategory,
          decades: Object.entries(decades)
            .sort((a, b) => {
              if (a[0] === 'Sebelum 1950') return -1;
              if (b[0] === 'Sebelum 1950') return 1;
              return a[0].localeCompare(b[0]);
            })
            .map(([label, value]) => ({ label, value })),
          withoutValidYear,
          topAuthors: Object.entries(authors)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([label, value]) => ({ label, value })),
          withCover: catalog.filter(
            (book) => book.coverId || book.coverPath || book.coverUrl
              || overrides[book.id]?.cover_url,
          ).length,
        });
        setStatus('success');
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err.message);
          setStatus('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return (
    <main className="container page-enter">
      <h1 className="center">Statistik Koleksi</h1>
      <p className="center shelf-subtitle">
        Diolah dari katalog yang sama dengan halaman Produk: enam kategori
        Open Library ditambah buku koleksi kampus yang sudah terbit.
      </p>
      {status === 'loading' && <LoadingSkeleton />}
      {status === 'error' && (
        <ErrorState message={errorMsg} onRetry={() => setAttempt((n) => n + 1)} />
      )}
      {status === 'success' && stats && (
        <>
          {stats.total === 0 && (
            <p role="status">
              Belum ada buku untuk ditampilkan.{' '}
              <button type="button" className="link-btn" onClick={() => setAttempt((n) => n + 1)}>
                Coba lagi
              </button>
            </p>
          )}
          {unavailable.length > 0 && (
            <p role="status">
              Sebagian kategori katalog belum tersedia: {unavailable.map((c) => c.label).join(', ')}.{' '}
              <button type="button" className="link-btn" onClick={() => setAttempt((n) => n + 1)}>
                Coba lagi
              </button>
            </p>
          )}
          {incomplete.length > 0 && (
            <p role="status">
              Sebagian kategori katalog belum lengkap dari Open Library:{' '}
              {incomplete.map((c) => `${c.label} (${c.got} buku)`).join(', ')}.
              Angka di bawah sementara dan memakai hitungan yang sama
              dengan dashboard admin.{' '}
              <button type="button" className="link-btn" onClick={() => setAttempt((n) => n + 1)}>
                Coba lagi
              </button>
            </p>
          )}
          {dbUnavailable && (
            <p role="status">
              Buku koleksi kampus dari database belum dapat dimuat, jadi
              statistik ini sementara hanya dari katalog Open Library.
            </p>
          )}
          <div className="stat-cards">
            <div className="stat-card">
              <strong>{stats.total}</strong><span>Buku terdata</span>
            </div>
            <div className="stat-card">
              <strong>{stats.perCategory.length}</strong><span>Kategori</span>
            </div>
            <div className="stat-card">
              <strong>{stats.total ? Math.round((stats.withCover / stats.total) * 100) : 0}%</strong>
              <span>Punya sampul</span>
            </div>
          </div>

          <section className="card-form stat-section">
            <h2>Buku per Kategori</h2>
            {stats.perCategory.map((s) => (
              <Bar
                key={s.label}
                {...s}
                suffix="buku"
                max={Math.max(...stats.perCategory.map((x) => x.value), 1)}
              />
            ))}
            <ul className="stat-legend" aria-label="Legenda kategori">
              {stats.perCategory.map((s, i) => (
                <li key={s.label}>
                  <span className={`stat-legend-dot stat-legend-${i % 7}`} aria-hidden="true" />
                  {s.label}: {s.value} buku
                  {stats.total ? ` (${Math.round((s.value / stats.total) * 100)}%)` : ''}
                </li>
              ))}
            </ul>
          </section>

          <section className="card-form stat-section">
            <h2>Sebaran Dekade Terbit</h2>
            {stats.decades.length === 0
              ? <p>Belum ada buku dengan tahun terbit yang valid.</p>
              : stats.decades.map((s) => (
                <Bar
                  key={s.label}
                  {...s}
                  suffix="buku"
                  max={Math.max(...stats.decades.map((x) => x.value), 1)}
                />
              ))}
            {stats.withoutValidYear > 0 && (
              <p className="book-meta">
                {stats.withoutValidYear} buku tanpa tahun terbit yang valid
                tidak masuk grafik dekade ini.
              </p>
            )}
          </section>

          <section className="card-form stat-section">
            <h2>Penulis Terbanyak</h2>
            {stats.topAuthors.length === 0
              ? <p>Belum ada data penulis.</p>
              : stats.topAuthors.map((s) => (
                <Bar key={s.label} {...s} max={stats.topAuthors[0]?.value || 1} suffix=" buku" />
              ))}
          </section>

          <section className="card-form stat-section">
            <h2>Statistik Katalog Saja</h2>
            <p>
              Peringkat pembaca teraktif tidak ditampilkan di halaman publik:
              data peminjaman anggota lain tidak dapat dibaca pengunjung
              demi privasi, jadi angka di halaman ini hanya berasal dari
              katalog buku di atas.
            </p>
          </section>
        </>
      )}
    </main>
  );
}
