// ============================================================
// pages/BookDetailPage.jsx — detail satu buku.
// Data ringkas datang dari kartu (props), deskripsi lengkap
// diambil dari API saat halaman dibuka (useEffect + fetch).
// ============================================================
import { useCallback, useEffect, useState } from 'react';
import { fetchBookDetail } from '../services/api.js';
import { useBorrow } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorState } from '../components/StatusViews.jsx';
import Book3D from '../components/Book3D.jsx';
import LibraryMap from '../components/LibraryMap.jsx';
import { shelfLocation } from '../services/location.js';
import Stars from '../components/Stars.jsx';
import { joinWaitlist, getOrders, getDiscussions, addDiscussion } from '../services/store.js';
import { bookRating, getReviews, addReview } from '../services/reviews.js';
import { logActivity } from '../services/store.js';

export default function BookDetailPage({ book, onBack, onToast, onNavigate }) {
  const { addBook, isBorrowed } = useBorrow();
  const { user } = useAuth();
  const [detail, setDetail] = useState(null);
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [reviews, setReviews] = useState(() => getReviews(book.id));
  const [myStars, setMyStars] = useState(5);
  const [myComment, setMyComment] = useState('');
  const loc = shelfLocation(book);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const data = await fetchBookDetail(book.id);
      setDetail(data);
      setStatus('success');
    } catch (err) {
      setErrorMsg(err.message);
      setStatus('error');
    }
  }, [book.id]);

  useEffect(() => {
    load();
  }, [load]);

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
          {status === 'error' && <ErrorState message={errorMsg} onRetry={load} />}
          {status === 'success' && (
            <>
              <h2>Deskripsi</h2>
              <p className="detail-desc">
                {detail.description ||
                  'Deskripsi belum tersedia di Open Library untuk buku ini.'}
              </p>
              {detail.subjects.length > 0 && (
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
          <form
            className="review-form"
            onSubmit={(e) => {
              e.preventDefault();
              addReview(book, user, myStars, myComment);
              logActivity(user.name, `Mengulas buku: ${book.title} (${myStars} bintang)`);
              setReviews(getReviews(book.id));
              setMyComment('');
              onToast('Ulasanmu terbit Terima kasih!');
            }}
          >
            <h3>Tulis Ulasanmu</h3>
            <div className="review-pick" aria-label="Pilih bintang">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button"
                  className={n <= myStars ? 'picked' : ''}
                  aria-label={`${n} bintang`}
                  onClick={() => setMyStars(n)}></button>
              ))}
            </div>
            <textarea rows="3" value={myComment}
              placeholder="Bagaimana pendapatmu tentang buku ini?"
              onChange={(e) => setMyComment(e.target.value)} />
            <button type="submit" className="btn btn-primary">Kirim Ulasan</button>
          </form>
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
