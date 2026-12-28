// ============================================================
// pages/BookDetailPage.jsx — detail satu buku.
// Buku Open Library: deskripsi dari API. Buku database (db-*):
// deskripsi & PDF dari database. Harga effectivePrice yang sama
// dengan kartu Produk, ulasan & rating asli dari database.
// ============================================================
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchBookDetail, coverUrl } from '../services/api.js';
import { isCatalogBookId, resolveBookDetail } from '../utils/bookResolver.js';
import { useBorrow } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorState } from '../components/StatusViews.jsx';
import Book3D from '../components/Book3D.jsx';
import LibraryMap from '../components/LibraryMap.jsx';
import { shelfLocation } from '../services/location.js';
import Stars from '../components/Stars.jsx';
import ReviewForm from '../components/ReviewForm.jsx';
import {
  fetchOverrides,
  fetchReviews,
  addReview,
  ratingSummary,
  fetchMyOrders,
  signedFileUrl,
} from '../services/db.js';
import { effectivePrice, isFreeBook, formatRupiah, saneYear } from '../services/pricing.js';

export default function BookDetailPage({ book, initialDetail, onBack, onToast, onNavigate }) {
  const { addBook, isBorrowed, addToCart, inCart } = useBorrow();
  const { user } = useAuth();
  const isDbBook = String(book.id).startsWith('db-') || book.source === 'database';
  const isCatalogBook = isCatalogBookId(book.id);
  const [detail, setDetail] = useState(initialDetail || (!isCatalogBook ? book : null));
  const [status, setStatus] = useState(initialDetail || !isCatalogBook ? 'success' : 'loading');
  const [attempt, retry] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [override, setOverride] = useState(book.override || null);
  const [overrideCover, setOverrideCover] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reviewsState, setReviewsState] = useState('loading'); // loading | success | error
  const [reviewsError, setReviewsError] = useState('');
  const [myOrders, setMyOrders] = useState([]);
  const [pdfMessage, setPdfMessage] = useState('');
  const [pdfPending, setPdfPending] = useState(false);
  const [overrideError, setOverrideError] = useState(false);

  const handleReaderOpen = useCallback((open) => setReaderOpen(open), []);

  // Detail Open Library hanya untuk buku katalog; buku database
  // memakai deskripsi yang tersimpan di database.
  useEffect(() => {
    if (initialDetail || !isCatalogBook) return undefined;
    const controller = new AbortController();
    let active = true;
    setStatus('loading');
    resolveBookDetail(book.id, fetchBookDetail, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        if (result.status !== 'ready') throw new Error('Detail buku tidak ditemukan.');
        setDetail(result.book);
        setStatus('success');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err.message);
        setStatus('error');
      });
    return () => { active = false; controller.abort(); };
  }, [book.id, initialDetail, isCatalogBook, attempt]);

  // Penyesuaian admin terbaru (harga/diskon/judul/sampul) dari database.
  useEffect(() => {
    let active = true;
    fetchOverrides()
      .then(async (map) => {
        if (!active) return;
        const fresh = map?.[book.id] || null;
        if (fresh) setOverride(fresh);
        const coverPath = fresh?.cover_url;
        if (coverPath) {
          const url = await signedFileUrl(coverPath).catch(() => null);
          if (active) {
            setOverrideCover(url || (/^https?:\/\//.test(coverPath) ? coverPath : null));
          }
        }
      })
      .catch(() => {
        // Harga dari kartu tetap dipakai, tetapi beri tahu pengguna.
        if (active) setOverrideError(true);
      });
    return () => { active = false; };
  }, [book.id]);

  // Ulasan asli dari database.
  useEffect(() => {
    let active = true;
    setReviewsState('loading');
    fetchReviews(book.id)
      .then((rows) => {
        if (!active) return;
        setReviews(rows);
        setReviewsState('success');
      })
      .catch((err) => {
        if (!active) return;
        setReviewsError(err.message || 'Ulasan belum dapat dimuat.');
        setReviewsState('error');
      });
    return () => { active = false; };
  }, [book.id]);

  // Pesanan saya: untuk badge pembelian terverifikasi & akses PDF.
  useEffect(() => {
    let active = true;
    if (!user) {
      setMyOrders([]);
      return () => { active = false; };
    }
    fetchMyOrders()
      .then((rows) => { if (active) setMyOrders(rows); })
      .catch(() => { if (active) setMyOrders([]); });
    return () => { active = false; };
  }, [user]);

  const rawBook = book.sourceBook || book;
  const displayTitle = override?.title_override || book.title;
  const price = effectivePrice(rawBook, override);
  const free = isFreeBook(rawBook, override);
  const discount = Math.min(90, Math.max(0, Number(override?.discount) || 0));
  const priceBefore = discount > 0 && !free
    ? effectivePrice(rawBook, { ...override, discount: 0 })
    : null;
  const year = saneYear(book.year, book.category || book._category || book.categoryLabel || detail?.category);
  const authors = (book.authors?.length ? book.authors : detail?.authors) || [];
  const description = isDbBook
    ? (book.description || detail?.description || '')
    : (detail?.description || '');
  const coverSrc = overrideCover
    || book.coverSrc
    || book.coverUrl
    || book.cover
    || (book.coverId ? coverUrl(book.coverId, 'L') : null)
    || (detail?.coverId ? coverUrl(detail.coverId, 'L') : null);
  const displayBook = useMemo(
    () => ({ ...book, title: displayTitle, authors, coverSrc }),
    [book, displayTitle, authors, coverSrc],
  );

  const rating = ratingSummary(reviews);
  const purchased = myOrders.some(
    (order) => order.status === 'selesai'
      && (order.books || []).some((item) => String(item.id) === String(book.id)),
  );
  const isOwner = Boolean(user && book.owner && String(book.owner) === String(user.id));
  const pdfPath = book.pdfPath || override?.pdf_url || null;
  const borrowed = isBorrowed(book.id);
  const loc = shelfLocation(book);
  const shelfLabel = isDbBook && (book.shelf || book.category)
    ? [book.shelf, book.category].filter(Boolean).join(' · ')
    : loc.label;

  function requireLogin(action) {
    onToast?.(`Masuk atau daftar dulu untuk ${action}`);
    onNavigate?.('login');
  }

  function borrow() {
    if (!user) {
      requireLogin('meminjam buku');
      return;
    }
    addBook(displayBook);
    onToast?.(`"${displayTitle}" ditambah ke Daftar Pinjam`);
  }

  function buy() {
    if (!user) {
      requireLogin('membeli buku');
      return;
    }
    // Harga akhir yang sama persis dengan yang ditampilkan di sini.
    addToCart({ ...displayBook, price });
    localStorage.setItem('perpuskita-dashboard-section', 'orders');
    onNavigate?.('dashboard');
  }

  async function openPdf() {
    if (!user) {
      requireLogin('membuka PDF buku');
      return;
    }
    if (!isOwner && !purchased && !(free && book.status === "posted")) {
      setPdfMessage(
        'PDF asli hanya dapat dibuka oleh pemilik buku atau pembeli yang '
        + 'pesanannya sudah selesai. Selesaikan pembelian di Pesanan Saya, '
        + 'lalu kembali ke halaman ini.',
      );
      return;
    }
    setPdfPending(true);
    setPdfMessage('');
    try {
      const url = await signedFileUrl(pdfPath);
      if (!url) {
        setPdfMessage(
          'PDF belum dapat dibuka dari penyimpanan. Berkasnya mungkin belum '
          + 'tersedia atau izin aksesnya belum aktif; hubungi admin lewat '
          + 'dashboard/notifikasi bila ini bukumu.',
        );
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setPdfMessage('PDF belum dapat dibuka. Periksa koneksi lalu coba lagi.');
    } finally {
      setPdfPending(false);
    }
  }

  return (
    <main className="container page-enter">
      <button type="button" className="btn btn-ghost back-btn" onClick={onBack}>
        ← Kembali ke katalog
      </button>

      <article
        className="detail-layout"
        style={readerOpen ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}
      >
        <div
          className="detail-cover-wrap"
          style={readerOpen
            ? { maxWidth: '560px', width: '100%', marginInline: 'auto', position: 'relative', zIndex: 1 }
            : { position: 'relative', zIndex: 1 }}
        >
          {/* Buku 3D yang bisa diklik untuk dibuka seperti buku nyata.
              Saat terbuka, layout jadi satu kolom supaya reader tidak
              menimpa sinopsis/denah di sebelahnya. */}
          <Book3D
            book={displayBook}
            description={description || undefined}
            onOpenChange={handleReaderOpen}
            onNeedLogin={() => {
              onToast?.('Batas 5 halaman pengunjung. Masuk atau daftar untuk lanjut membaca');
              onNavigate?.('login');
            }}
          />
        </div>

        <div className="detail-body">
          <h1>{displayTitle}</h1>
          <p className="book-author">
            {authors.length > 0 ? authors.join(', ') : 'Penulis tidak diketahui'}
          </p>
          <p className="book-meta">
            {year ? `Terbit pertama ${year}` : ''}
            {book.pages ? `${year ? ' · ' : ''}${book.pages} halaman` : ''}
            {isDbBook && book.publisher ? ` · ${book.publisher}` : ''}
            {!isDbBook && detail?.firstPublishDate ? ` · ${detail.firstPublishDate}` : ''}
          </p>
          <p className="product-stars">
            {reviewsState === 'success'
              ? <Stars rating={rating.rating} count={rating.count} size="1.25rem" />
              : <span className="stars-num">{reviewsState === 'loading' ? 'Memuat rating…' : 'Rating belum tersedia'}</span>}
          </p>
          <p className={`product-price ${free ? 'product-price-free' : ''}`}>
            {free ? 'Gratis dibaca' : formatRupiah(price)}
            {priceBefore != null && priceBefore > price && (
              <span style={{ marginLeft: '0.5rem', fontSize: '0.85rem', color: '#d9b45b' }}>
                Diskon {discount}% dari {formatRupiah(priceBefore)}
              </span>
            )}
          </p>
          <p className="shelf-location">
            Lokasi di perpustakaan: <strong>{shelfLabel}</strong>{' '}
            <button type="button" className="link-btn" onClick={() => setShowMap((v) => !v)}>
              {showMap ? 'Sembunyikan denah' : 'Lihat denah'}
            </button>
          </p>
          {showMap && <LibraryMap book={displayBook} />}

          {status === 'loading' && (
            <div aria-busy="true">
              <div className="skeleton-line shimmer" />
              <div className="skeleton-line shimmer" />
              <div className="skeleton-line short shimmer" />
            </div>
          )}
          {status === 'error' && <ErrorState message={errorMsg} onRetry={() => retry((n) => n + 1)} />}
          {status === 'success' && (
            <>
              <h2>Deskripsi</h2>
              <p className="detail-desc">
                {description
                  || (isDbBook
                    ? 'Deskripsi belum diisi untuk buku koleksi kampus ini.'
                    : 'Deskripsi belum tersedia di Open Library untuk buku ini.')}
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

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '1rem' }}>
            <button
              type="button"
              className="btn btn-primary btn-large"
              disabled={Boolean(user) && borrowed}
              onClick={borrow}
            >
              {user && borrowed ? '✓ Sudah di Daftar Pinjam' : '+ Tambah ke Daftar Pinjam'}
            </button>
            {!free && (
              <button type="button" className="btn btn-primary btn-large" onClick={buy}>
                {user && inCart(book.id) ? '✓ Di Pesanan Saya' : `Beli ${formatRupiah(price)}`}
              </button>
            )}
            {pdfPath && (
              <button
                type="button"
                className="btn btn-ghost btn-large"
                disabled={pdfPending}
                onClick={openPdf}
              >
                {pdfPending ? 'Menyiapkan PDF…' : 'Baca PDF Asli'}
              </button>
            )}
          </div>
          {overrideError && (
            <p className="book-meta" role="status" style={{ marginTop: '0.5rem' }}>
              Penyesuaian harga admin belum dapat dimuat; harga di atas
              memakai data terakhir dari katalog.
            </p>
          )}
          {pdfPath && (
            <p className="book-meta" style={{ marginTop: '0.5rem' }}>
              PDF asli untuk pemilik, pembeli yang pesanannya selesai, atau anggota login untuk buku gratis terbit.
            </p>
          )}
          {pdfMessage && (
            <p className="form-error" role="alert" style={{ marginTop: '0.5rem' }}>{pdfMessage}</p>
          )}
        </div>
      </article>

      <section className="container reviews-section">
        <h2>Ulasan Pembaca</h2>
        {reviewsState === 'loading' && <p>Memuat ulasan…</p>}
        {reviewsState === 'error' && (
          <p className="form-error" role="alert">
            {reviewsError} Ulasan belum dapat ditampilkan; coba muat ulang halaman.
          </p>
        )}
        {reviewsState === 'success' && reviews.length === 0 && (
          <p>Belum ada ulasan untuk buku ini. Jadilah pembaca pertama yang memberi bintang.</p>
        )}
        {reviewsState === 'success' && reviews.length > 0 && (
          <ul className="review-list">
            {reviews.map((r) => {
              // Badge hanya terbukti untuk ulasan milik sendiri: pesanan
              // anggota lain tidak dapat (dan tidak boleh) dibaca publik.
              const verified = Boolean(
                user && purchased && r.userId && String(r.userId) === String(user.id),
              );
              return (
                <li key={r.id} className="review-item">
                  <strong>
                    {r.name}
                    {verified ? ' ✓ Pembelian Terverifikasi' : ''}
                  </strong>{' '}
                  <Stars rating={r.stars} count={1} />
                  {r.at && (
                    <small> · {new Date(r.at).toLocaleDateString('id-ID')}</small>
                  )}
                  {r.comment && <p>{r.comment}</p>}
                </li>
              );
            })}
          </ul>
        )}
        {user ? (
          <ReviewForm
            onSubmit={async ({ stars, comment }) => {
              const saved = await addReview(displayBook, user, stars, comment);
              setReviews((prev) => [saved, ...prev]);
              setReviewsState('success');
              onToast?.('Ulasanmu terbit. Terima kasih!');
            }}
          />
        ) : (
          <p>
            <button type="button" className="link-btn" onClick={() => onNavigate?.('login')}>
              Masuk
            </button>{' '}
            untuk menulis ulasan dan memberi bintang.
          </p>
        )}
      </section>
    </main>
  );
}
