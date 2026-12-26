import { scienceScore } from '../utils/catalog.js';
import { createLatestRequest } from '../utils/latestRequest.js';
// ============================================================
// pages/ProductsPage.jsx — halaman Produk: menampilkan buku-buku
// dari Open Library, ada yang GRATIS bisa langsung dibaca dan
// ada e-book BERBAYAR yang bisa dibeli (masuk keranjang).
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchBooksBySubject, searchBooks, coverUrl } from '../services/api.js';
import { useBorrow, bookPrice, formatRupiah } from '../context/BorrowContext.jsx';
import SearchBar from '../components/SearchBar.jsx';
import CategoryFilter from '../components/CategoryFilter.jsx';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/StatusViews.jsx';
import CartPage from './CartPage.jsx';
import { readJson, writeJson, logActivity } from '../services/store.js';
import { useAuth } from '../context/AuthContext.jsx';
import Stars from '../components/Stars.jsx';
import { bookRating } from '../services/reviews.js';

// Buku gratis ditentukan tetap dari id-nya (sekitar 1 dari 3 buku),
// supaya labelnya tidak berubah-ubah setiap halaman dimuat ulang.
export function isFreeBook(book) {
  // Buku upload (user/admin) membawa pilihan gratis/berbayar sendiri;
  // pilihan itu yang berlaku, bukan tebakan dari id.
  if (typeof book?.free === 'boolean') return book.free;
  let hash = 0;
  for (const ch of String(book.id)) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  return hash % 3 === 0;
}

export default function ProductsPage({ onOpenBook, onToast, onNavigate }) {
  const { addToCart, inCart, addBook, isBorrowed } = useBorrow();
  const { user } = useAuth();
  const [books, setBooks] = useState([]);
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [category, setCategory] = useState('programming');
  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState('semua'); // semua | gratis | berbayar
  const requests = useRef(null);
  if (!requests.current) requests.current = createLatestRequest();
  const [overrideRevision, setOverrideRevision] = useState(0);

  const load = useCallback(async () => {
    const request = requests.current.start();
    setStatus('loading');
    try {
      const data = keyword
        ? await searchBooks(keyword, 24, { signal: request.signal })
        : category === 'science'
          ? await searchBooks('subject:science', 24, { signal: request.signal })
          : await fetchBooksBySubject(category, 24, { signal: request.signal });
      if (!request.isCurrent()) return;
      setBooks(data);
      setStatus('success');
    } catch (err) {
      if (!request.isCurrent()) return;
      setErrorMsg(err.message);
      setStatus('error');
    }
  }, [category, keyword]);

  useEffect(() => {
    load();
    return () => requests.current.cancel();
  }, [load]);

  useEffect(() => {
    let active = true;
    import('../services/supabase.js').then(async ({ supabase }) => {
      if (!supabase) return;
      const { data } = await supabase.from('catalog_overrides').select('*');
      if (active && data?.length) {
        const map = {};
        data.forEach((d) => { map[d.book_id] = { price: d.price, discount: d.discount, hidden: d.hidden }; });
        writeJson('perpuskita-catalog-overrides', { ...readJson('perpuskita-catalog-overrides', {}), ...map });
        setOverrideRevision(value => value + 1);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  // Buku hasil upload user/admin (koleksi lokal) ikut tampil di Produk,
  // di depan katalog Open Library. Kategori lokal dipetakan ke chip
  // kategori; kategori tanpa padanan chip (mis. Koleksi Umum, Sastra)
  // tampil di semua kategori supaya upload bawaan tidak hilang.
  // Buku berstatus draft tidak tampil ke publik.
  const shown = useMemo(() => {
    const subjectOf = {
      Pemrograman: 'programming', Sains: 'science',
      Sejarah: 'history', Fiksi: 'fiction', Bisnis: 'business', Seni: 'art',
    };
    const kw = keyword.trim().toLowerCase();
    const local = readJson('perpuskita-custom-books', []).filter((b) => {
      if (b.status && b.status !== 'posted') return false;
      if (kw) {
        return `${b.title} ${(b.authors || []).join(' ')}`.toLowerCase().includes(kw);
      }
      const subject = subjectOf[b.category || b.shelf];
      return !subject || subject === category;
    });
    const seen = new Set(local.map((b) => b.id));
    const seenTitle = new Set();
    const deduped = books.filter((b) => {
      const key = String(b.title || '').trim().toLowerCase();
      if (!key || seenTitle.has(key)) return false;
      seenTitle.add(key);
      return true;
    });
    // Prefer explicit science subjects when the provider supplies them.
    // Keep unknown metadata and preserve the provider's order within each group.
    const ranked = !kw && category === 'science'
      ? [...deduped].sort((a, b) => scienceScore(b) - scienceScore(a))
      : deduped;
    const overrides = readJson('perpuskita-catalog-overrides', {});
    return [...local, ...ranked.filter((b) => !seen.has(b.id) && !overrides[b.id]?.hidden)].filter((b) =>
      filter === 'semua' ? true : filter === 'gratis' ? isFreeBook(b) : !isFreeBook(b),
    );
  }, [books, filter, category, keyword, overrideRevision]);

  return (
    <main className="container page-enter">
      <h1 className="page-title">Produk Buku</h1>
      <p className="page-subtitle">
        Berbagai buku dan e-book: yang <strong>gratis</strong> bisa langsung
        dibaca, yang <strong>berbayar</strong> bisa dibeli setelah masuk akun.
      </p>

      <SearchBar onSearch={setKeyword} />
      {keyword && (
        <p className="search-note">
          Hasil pencarian untuk “{keyword}”.{' '}
          <button type="button" className="link-btn" onClick={() => setKeyword('')}>
            Kembali ke kategori
          </button>
        </p>
      )}
      {!keyword && <CategoryFilter active={category} onSelect={setCategory} />}

      <div className="product-filter" role="group" aria-label="Filter harga">
        {[
          ['semua', 'Semua'],
          ['gratis', '✓ Gratis'],
          ['berbayar', 'Rp Berbayar'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`product-filter-btn ${filter === value ? 'product-filter-active' : ''}`}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {status === 'loading' && <LoadingSkeleton />}
      {status === 'error' && <ErrorState message={errorMsg} onRetry={load} />}
      {status === 'success' && shown.length === 0 && (
        <EmptyState
          title="Tidak ada buku"
          message="Tidak ada buku yang cocok. Coba kata kunci, kategori, atau filter lain."
        />
      )}
      {status === 'success' && shown.length > 0 && (
        <section className="product-grid">
          {shown.map((book) => {
            const ov = readJson('perpuskita-catalog-overrides', {})[book.id] || {};
            const free = ov.price === 0 ? true : isFreeBook(book);
            const harga = ov.price ?? bookPrice(book);
            const hargaAkhir = Math.round(harga * (1 - (ov.discount || 0) / 100));
            const owned = inCart(book.id);
            return (
              <article key={book.id} className="product-card">
                <button
                  type="button"
                  className="product-cover"
                  onClick={() => onOpenBook(book)}
                  aria-label={`Lihat ${book.title}`}
                >
                  {book.cover || book.coverData ? (
                        <img src={book.cover || book.coverData} alt="" loading="lazy" />
                      ) : book.coverId ? (
                    <img src={coverUrl(book.coverId, 'M')} alt="" loading="lazy" />
                  ) : (
                    <span className="product-cover-empty"></span>
                  )}
                  <span className={`product-badge ${free ? 'product-badge-free' : 'product-badge-paid'}`}>
                    {free ? 'GRATIS' : 'E-BOOK'}
                  </span>
                </button>
                <h3 className="product-title">{book.title}</h3>
                <p className="product-author">
                  {book.authors?.slice(0, 2).join(', ') || 'Penulis tidak diketahui'}
                  {book.year ? ` · ${book.year}` : ''}
                </p>
                <p className="product-stars">
                  <Stars {...bookRating(book)} />
                </p>
                <p className={`product-price ${free ? 'product-price-free' : ''}`}>
                  {free ? 'Gratis dibaca' : (ov.discount ? `${formatRupiah(hargaAkhir)} (diskon ${ov.discount}%)` : formatRupiah(harga))}
                </p>
                <div className="product-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => onOpenBook(book)}>
                    Baca
                  </button>
                  {!user && !free ? (
                    /* Pengunjung publik: hanya Baca & Beli.
                       Beli mengarahkan ke login/daftar dulu. */
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        onToast?.('Masuk atau daftar dulu untuk membeli ');
                        onNavigate?.('login');
                      }}
                    >
                      Beli
                    </button>
                  ) : !user ? null : (
                    /* Sudah login: akses terbuka lebih banyak. */
                    <>
                      <button
                        type="button"
                        className={`btn ${readJson('perpuskita-favorites', []).some((f) => f.id === book.id) ? 'btn-primary' : 'btn-ghost'}`}
                        aria-label="Tandai favorit"
                        onClick={() => {
                          const favs = readJson('perpuskita-favorites', []);
                          if (favs.some((f) => f.id === book.id)) {
                            writeJson('perpuskita-favorites', favs.filter((f) => f.id !== book.id));
                            onToast?.('Dihapus dari favorit');
                          } else {
                            writeJson('perpuskita-favorites', [
                              {
                                id: book.id, title: book.title, authors: book.authors,
                                coverId: book.coverId, cover: book.cover || null,
                                coverData: book.coverData || '', year: book.year,
                                free, price: free ? 0 : bookPrice(book),
                              },
                              ...favs,
                            ]);
                            onToast?.('Ditandai favorit ♥'); logActivity(user.name, `Menandai favorit: ${book.title}`);
                          }
                        }}
                      >
                        ♥ Favorit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={isBorrowed(book.id)}
                        onClick={() => {
                          addBook(book);
                          onToast?.(`“${book.title}” masuk Daftar Pinjam`);
                        }}
                      >
                        {isBorrowed(book.id) ? '✓ Dipinjam' : 'Pinjam'}
                      </button>
                      {!free && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={owned}
                          onClick={() => {
                            addToCart(book); localStorage.setItem('perpuskita-dashboard-section','orders'); onNavigate?.('dashboard');
                          }}
                        >
                          {owned ? '✓ Di Pesanan' : 'Beli'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Keranjang & checkout hanya untuk yang sudah login */}
      {user && (
        <p style={{ textAlign: 'center', margin: '1.2rem 0' }}>
          <button type="button" className="btn btn-primary" onClick={() => { localStorage.setItem('perpuskita-dashboard-section','orders'); onNavigate?.('dashboard'); }}>
            Lihat Pesanan Saya &amp; Bayar
          </button>
        </p>
      )}
    </main>
  );
}
