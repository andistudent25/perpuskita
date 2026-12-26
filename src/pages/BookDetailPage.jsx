// ============================================================
// pages/BookDetailPage.jsx — detail satu buku.
// Data ringkas datang dari kartu (props), deskripsi lengkap
// diambil dari API saat halaman dibuka (useEffect + fetch).
// ============================================================
import { useEffect, useState } from 'react';
import { fetchBookDetail } from '../services/api.js';
import { isCatalogBookId, resolveBookDetail } from '../utils/bookResolver.js';
import { useBorrow } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorState } from '../components/StatusViews.jsx';
import Book3D from '../components/Book3D.jsx';
import LibraryMap from '../components/LibraryMap.jsx';
import { shelfLocation } from '../services/location.js';
import Stars from '../components/Stars.jsx';
import ReviewForm from '../components/ReviewForm.jsx';
import { joinWaitlist, getOrders, getDiscussions, addDiscussion } from '../services/store.js';
import { bookRating, getReviews, addReview } from '../services/reviews.js';
import { logActivity } from '../services/store.js';

export default function BookDetailPage({ book, initialDetail, onBack, onToast, onNavigate }) {
  const { addBook, isBorrowed } = useBorrow();
  const { user } = useAuth();
  const localBook = !isCatalogBookId(book.id);
  const [detail, setDetail] = useState(initialDetail || (localBook ? book : null));
  const [status, setStatus] = useState(initialDetail || localBook ? 'success' : 'loading');
  const [attempt, retry] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [reviews, setReviews] = useState(() => getReviews(book.id));
  const loc = shelfLocation(book);

  useEffect(() => {
    if (initialDetail || localBook) return;
    const controller = new AbortController();
    let active = true;
    setStatus('loading');
    resolveBookDetail(book.id, fetchBookDetail, { signal: controller.signal }).then(result => {
      if (!active) return;
      if (result.status !== 'ready') throw new Error('Detail buku tidak ditemukan.');
      setDetail(result.book);
      setStatus('success');
    }).catch(err => {
      if (!active) return;
      setErrorMsg(err.message);
      setStatus('error');
    });
    return () => { active = false; controller.abort(); };
  }, [book.id, initialDetail, localBook, attempt]);

  const borrowed = isBorrowed(book.id);

  return (
    <main className="container page-enter">
      <button type="button" className="btn btn-ghost back-btn" onClick={onBack}>
        ← Kembali ke katalog
      </button>

      <article className="detail-layout">
        <div className="detail-cover-wrap">
          {/* Buku 3D yang bisa diklik untuk dibuka seperti buku nyata */}
          <Book3D book={book} description={detail?.description}
            onNeedLogin={() => { onToast('Batas 5 halaman pengunjung. Masuk atau daftar untuk lanjut membaca '); onNavigate?.('login'); }} />
        </div>

        <div className="detail-body">
          <h1>{book.title}</h1>
          <p className="book-author">
            {book.authors.length > 0 ? book.authors.join(', ') : 'Penulis tidak diketahui'}
          </p>
          <p className="book-meta">
            {book.year ? `Terbit pertama ${book.year}` : ''}
            {book.pages ? ` · ${book.pages} halaman` : ''}
            {detail?.firstPublishDate ? ` · ${detail.firstPublishDate}` : ''}
          </p>
          <p className="shelf-location">
            Lokasi di perpustakaan: <strong>{loc.label}</strong>{' '}
            <button type="button" className="link-btn" onClick={() => setShowMap((v) => !v)}>
              {showMap ? 'Sembunyikan denah' : 'Lihat denah'}
            </button>
          </p>
          {showMap && <LibraryMap book={book} />}

          {status === 'loading' && (
            <div aria-busy="true">
              <div className="skeleton-line shimmer" />
              <div className="skeleton-line shimmer" />
              <div className="skeleton-line short shimmer" />
            </div>
          )}
          {status === 'error' && <ErrorState message={errorMsg} onRetry={() => retry(n => n + 1)} />}
          {status === 'success' && (
            <>
              <h2>Deskripsi</h2>
              <p className="detail-desc">
                {detail.description ||
                  'Deskripsi belum tersedia di Open Library untuk buku ini.'}
              </p>
              {Array.isArray(detail?.subjects) && detail.subjects.length > 0 && (
                <>
                  <h2>Subjek</h2>
                  <div className="category-row">
                    {detail.subjects.map((s) => (
                      <span className="chip chip-static" key={s}>{s}</span>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          <p className="product-stars">
            <Stars {...bookRating(book)} size="1.25rem" />
          </p>

          <button
            type="button"
            className="btn btn-primary btn-large"
            disabled={!!user && borrowed}
            onClick={() => {
              // Pengunjung publik tidak bisa meminjam: masuk dulu.
              if (!user) {
                onToast('Masuk atau daftar dulu untuk meminjam ');
                onNavigate?.('login');
                return;
              }
              addBook(book);
              onToast(`"${book.title}" ditambah ke Daftar Pinjam`);
            }}
          >
            {user && borrowed ? '✓ Sudah di Daftar Pinjam' : '+ Tambah ke Daftar Pinjam'}
          </button>
        </div>
      </article>

      <section className="container reviews-section">
        <h2>Ulasan Pembaca</h2>
        {reviews.length === 0 ? (
          <p>Belum ada ulasan tertulis. Rating bintang di atas dari pembaca sebelumnya.</p>
        ) : (
          <ul className="review-list">
            {reviews.map((r) => (
              <li key={r.id} className="review-item">
                <strong>{r.name}{getOrders().some((o) => o.email === r.email && o.status === 'selesai') ? ' ✓ Pembelian Terverifikasi' : ''}</strong>{' '}
                <Stars rating={r.stars} />
                <small> · {new Date(r.at).toLocaleDateString('id-ID')}</small>
                {r.comment && <p>{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
        {user ? (
          <ReviewForm onSubmit={({ stars, comment }) => {
            addReview(book, user, stars, comment);
            logActivity(user.name, `Mengulas buku: ${book.title} (${stars} bintang)`);
            setReviews(getReviews(book.id));
            onToast('Ulasanmu terbit. Terima kasih!');
          }} />
        ) : (
          <p>
            <button type="button" className="link-btn"
              onClick={() => onNavigate?.('login')}>
              Masuk
            </button>{' '}
            untuk menulis ulasan dan memberi bintang.
          </p>
        )}
      </section>
      <section className="detail-reviews">
        <h2>Diskusi Buku</h2>
        {getDiscussions(book.id).map((d, i) => <p key={i}><strong>{d.name}:</strong> {d.text}</p>)}
        {user ? (
          <form onSubmit={(e) => { e.preventDefault(); const text = e.target.elements.disc.value.trim(); if (!text) return; addDiscussion({ bookId: book.id, name: user.name, text }); e.target.reset(); onToast('Komentar diskusi terkirim '); }}>
            <input name="disc" placeholder="Tulis pendapatmu tentang buku ini…" required />
            <button type="submit" className="btn btn-primary">Kirim Diskusi</button>
          </form>
        ) : <p>Masuk untuk ikut diskusi.</p>}
      </section>
    </main>
  );
}
