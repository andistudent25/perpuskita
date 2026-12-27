// ============================================================
// pages/StatsPage.jsx — statistik koleksi perpustakaan.
// Mengambil buku dari enam kategori API lalu mengolahnya:
// jumlah per kategori, sebaran dekade terbit, dan penulis
// terbanyak. Grafik batang murni CSS (lebar persen).
// ============================================================
import { useEffect, useState } from 'react';
import { fetchBooksBySubject } from '../services/api.js';
import { ErrorState, LoadingSkeleton } from '../components/StatusViews.jsx';

const CATEGORIES = [
  { key: 'programming', label: 'Pemrograman' },
  { key: 'science', label: 'Sains' },
  { key: 'history', label: 'Sejarah' },
  { key: 'fiction', label: 'Fiksi' },
  { key: 'business', label: 'Bisnis' },
  { key: 'art', label: 'Seni' },
];

function Bar({ label, value, max, suffix = '' }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="stat-bar-row">
      <span className="stat-bar-label">{label}</span>
      <span className="stat-bar-track">
        <span className="stat-bar-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="stat-bar-value">{value}{suffix}</span>
    </div>
  );
}

export default function StatsPage() {
  const activity = (() => { try { return JSON.parse(localStorage.getItem('perpuskita-activity') || '[]'); } catch { return []; } })();
  const counts = {};
  activity.forEach((a) => { if (a.actor) counts[a.actor] = (counts[a.actor] || 0) + 1; });
  const leaderboard = Object.entries(counts).filter(([name]) => !/admin|demo/i.test(name)).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [stats, setStats] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [unavailable, setUnavailable] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setStatus('loading');
    (async () => {
      try {
        const settled = await Promise.allSettled(
          CATEGORIES.map(async (c) => ({
            ...c,
            books: await fetchBooksBySubject(c.key, 24, { signal: controller.signal }),
          })),
        );
        if (cancelled) return;
        const results = settled.filter(r => r.status === 'fulfilled').map(r => r.value);
        if (!results.length) throw new Error('Statistik katalog belum tersedia.');
        setUnavailable(CATEGORIES.filter((_, i) => settled[i].status === 'rejected'));
        const all = results.flatMap((r) => r.books);
        const decades = {};
        const authors = {};
        all.forEach((b) => {
          // Semua buku terhitung di grafik: yang sangat lama
          // dikelompokkan, yang tanpa tahun tetap ditampilkan,
          // jadi total grafik selalu sama dengan total koleksi.
          const d = !b.year
            ? 'Tanpa tahun'
            : b.year < 1950
              ? 'Sebelum 1950'
              : `${Math.floor(b.year / 10) * 10}-an`;
          decades[d] = (decades[d] || 0) + 1;
          b.authors.forEach((a) => {
            authors[a] = (authors[a] || 0) + 1;
          });
        });
        setStats({
          total: all.length,
          perCategory: results.map((r) => ({ label: r.label, value: r.books.length })),
          decades: Object.entries(decades)
            .sort((a, b) =>
              a[0] === 'Tahun tidak diketahui' ? 1
              : b[0] === 'Tahun tidak diketahui' ? -1
              : a[0].localeCompare(b[0]))
            .map(([label, value]) => ({ label, value })),
          topAuthors: Object.entries(authors)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([label, value]) => ({ label, value })),
          withCover: all.filter((b) => b.coverId).length,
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
      controller.abort();
    };
  }, [attempt]);

  return (
    <main className="container page-enter">
      <h1 className="center">Statistik Koleksi</h1>
      <p className="center shelf-subtitle">
        Diolah dari enam kategori katalog perpustakaan.
      </p>
      {status === 'loading' && <LoadingSkeleton />}
      {status === 'error' && (
        <ErrorState message={errorMsg} onRetry={() => setAttempt(n => n + 1)} />
      )}
      {status === 'success' && stats && (
        <>
          {stats.total === 0 && <p role="status">Belum ada buku untuk ditampilkan.{' '}
            <button type="button" className="link-btn" onClick={() => setAttempt(n => n + 1)}>Coba lagi</button>
          </p>}
          {unavailable.length > 0 && <p role="status">
            Sebagian kategori belum tersedia. {unavailable.map(c => c.label).join(', ')}.{' '}
            <button type="button" className="link-btn" onClick={() => setAttempt(n => n + 1)}>Coba lagi</button>
          </p>}
          <div className="stat-cards">
            <div className="stat-card">
              <strong>{stats.total}</strong><span>Buku terdata</span>
            </div>
            <div className="stat-card">
              <strong>{CATEGORIES.length}</strong><span>Kategori</span>
            </div>
            <div className="stat-card">
              <strong>{stats.total ? Math.round((stats.withCover / stats.total) * 100) : 0}%</strong>
              <span>Punya sampul</span>
            </div>
          </div>

          <section className="card-form stat-section">
            <h2>Buku per Kategori</h2>
            {stats.perCategory.map((s) => (
              <Bar key={s.label} {...s} max={Math.max(...stats.perCategory.map((x) => x.value))} />
            ))}
          </section>

          <section className="card-form stat-section">
            <h2>Sebaran Dekade Terbit</h2>
            {stats.decades.map((s) => (
              <Bar key={s.label} {...s} max={Math.max(...stats.decades.map((x) => x.value))} />
            ))}
          </section>

          <section className="card-form stat-section">
            <h2>Penulis Terbanyak</h2>
            {stats.topAuthors.map((s) => (
              <Bar key={s.label} {...s} max={stats.topAuthors[0]?.value || 1} suffix=" buku" />
            ))}
          </section>
        </>
      )}
      <section className="stats-card">
        <h2>Leaderboard Pembaca Teraktif</h2>
        {leaderboard.length === 0
          ? <p>Belum ada aktivitas tercatat.</p>
          : <ol>{leaderboard.map(([name, n]) => <li key={name}>{name} — {n} aktivitas</li>)}</ol>}
      </section>
    </main>
  );
}
