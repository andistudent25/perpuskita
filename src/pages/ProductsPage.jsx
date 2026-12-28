// ============================================================
// pages/ProductsPage.jsx — halaman Produk: katalog gabungan
// Open Library + buku koleksi kampus yang sudah terbit (posted)
// di database. Harga dari pricing.js (effectivePrice), penyesuaian
// admin dari catalog_overrides, favorit & rating dari database.
// Beli langsung menuju Pesanan Saya (tanpa halaman perantara).
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchBooksBySubject, searchBooks, coverUrl } from '../services/api.js';
import { useBorrow } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import SearchBar from '../components/SearchBar.jsx';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/StatusViews.jsx';
import Stars from '../components/Stars.jsx';
import { scienceScore } from '../utils/catalog.js';
import { createLatestRequest } from '../utils/latestRequest.js';
import {
  fetchPostedBooks,
  withSignedCovers,
  fetchOverrides,
  fetchCategories,
  fetchFavorites,
  addFavorite,
  removeFavorite,
  fetchAllReviews,
  ratingSummary,
  signedFileUrl,
} from '../services/db.js';
import { effectivePrice, isFreeBook, formatRupiah, saneYear } from '../services/pricing.js';
import { matchesBookSearch, sortBySearchRelevance } from '../services/bookSearch.js';
import { fetchSharedCatalog } from '../services/catalog.js';

// Dipertahankan untuk pemakai lama (mis. Perpustakaan 3D).
export { isFreeBook };

const ALL_CHIP = { key: 'all', label: 'Semua', subject: null, dbNames: [] };

const DEFAULT_CHIPS = [
  { key: 'subject:programming', label: 'Pemrograman', subject: 'programming', dbNames: ['pemrograman', 'programming'] },
  { key: 'subject:science', label: 'Sains', subject: 'science', dbNames: ['sains', 'science'] },
  { key: 'subject:history', label: 'Sejarah', subject: 'history', dbNames: ['sejarah', 'history'] },
  { key: 'subject:fiction', label: 'Fiksi', subject: 'fiction', dbNames: ['fiksi', 'fiction'] },
  { key: 'subject:business', label: 'Bisnis', subject: 'business', dbNames: ['bisnis', 'business'] },
  { key: 'subject:art', label: 'Seni', subject: 'art', dbNames: ['seni', 'art'] },
];

// Nama kategori (Indonesia/Inggris) -> subjek Open Library yang ada.
const SUBJECT_BY_NAME = {
  pemrograman: 'programming', programming: 'programming', komputer: 'programming',
  'ilmu komputer': 'programming', teknologi: 'programming', informatika: 'programming',
  sains: 'science', science: 'science', 'ilmu pengetahuan': 'science',
  matematika: 'science', fisika: 'science', kimia: 'science', biologi: 'science',
  sejarah: 'history', history: 'history',
  fiksi: 'fiction', fiction: 'fiction', novel: 'fiction', sastra: 'fiction',
  bisnis: 'business', business: 'business', ekonomi: 'business', manajemen: 'business',
  seni: 'art', art: 'art', desain: 'art', musik: 'art',
};

const SORT_OPTIONS = [
  ['relevan', 'Relevan'],
  ['harga-asc', 'Harga termurah'],
  ['harga-desc', 'Harga termahal'],
  ['judul', 'Judul A–Z'],
  ['tahun-desc', 'Tahun terbaru'],
];

function norm(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function initialsOf(title) {
  const words = String(title || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'PK';
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

function chipForName(name) {
  const label = String(name || '').trim();
  const key = norm(label);
  const subject = SUBJECT_BY_NAME[key] || null;
  return {
    key: subject ? `subject:${subject}` : `db:${key}`,
    label: label || 'Koleksi Kampus',
    subject,
    dbNames: [key],
  };
}

function ProductCard({ book, rating, isFavorite, favoritePending, borrowed, inOrders, onOpen, onFavorite, onBorrow, onBuy }) {
  const [coverFailed, setCoverFailed] = useState(false);
  useEffect(() => { setCoverFailed(false); }, [book.coverSrc]);
  const discount = Math.min(90, Math.max(0, Number(book.override?.discount) || 0));
  const priceBefore = discount > 0 && !book.free
    ? effectivePrice(book.sourceBook, { ...book.override, discount: 0 })
    : null;

  return (
    <article className="product-card">
      <button
        type="button"
        className="product-cover"
        onClick={() => onOpen(book)}
        aria-label={`Lihat ${book.title}`}
      >
        {book.coverSrc && !coverFailed ? (
          <img src={book.coverSrc} alt="" loading="lazy" onError={() => setCoverFailed(true)} />
        ) : (
          <span
            className="product-cover-empty"
            aria-hidden="true"
            style={{
              display: 'grid',
              placeItems: 'center',
              alignContent: 'center',
              gap: '0.5rem',
              width: '100%',
              height: '100%',
              padding: '1rem',
              textAlign: 'center',
              background: 'linear-gradient(150deg, #0d3b2e, #14532d)',
              color: '#f3e9c8',
              fontSize: '1rem',
            }}
          >
            <span
              style={{
                display: 'grid',
                placeItems: 'center',
                width: '3.6rem',
                height: '3.6rem',
                borderRadius: '50%',
                border: '2px solid #d9b45b',
                color: '#d9b45b',
                fontSize: '1.25rem',
                fontWeight: 900,
                letterSpacing: '0.08em',
              }}
            >
              {initialsOf(book.title)}
            </span>
            <span style={{ fontWeight: 700, lineHeight: 1.3 }}>{book.title}</span>
          </span>
        )}
        <span className={`product-badge ${book.free ? 'product-badge-free' : 'product-badge-paid'}`}>
          {book.free ? 'GRATIS' : 'E-BOOK'}
        </span>
      </button>
      <h3 className="product-title">{book.title}</h3>
      <p className="product-author">
        {book.authors?.slice(0, 2).join(', ') || 'Penulis tidak diketahui'}
        {book.year ? ` · ${book.year}` : ''}
      </p>
      <p className="product-stars">
        <Stars rating={rating?.rating} count={rating?.count || 0} />
      </p>
      <p className={`product-price ${book.free ? 'product-price-free' : ''}`}>
        {book.free ? 'Gratis dibaca' : formatRupiah(book.price)}
        {priceBefore != null && priceBefore > book.price && (
          <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#d9b45b' }}>
            Diskon {discount}% dari {formatRupiah(priceBefore)}
          </span>
        )}
      </p>
      <div className="product-actions">
        <button type="button" className="btn btn-ghost" onClick={() => onOpen(book)}>
          Baca
        </button>
        <button
          type="button"
          className={`btn ${isFavorite ? 'btn-primary' : 'btn-ghost'}`}
          aria-label={isFavorite ? `Hapus ${book.title} dari favorit` : `Tandai ${book.title} sebagai favorit`}
          aria-pressed={isFavorite}
          disabled={favoritePending}
          onClick={() => onFavorite(book)}
        >
          {isFavorite ? '♥ Favorit' : '♡ Favorit'}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={borrowed}
          onClick={() => onBorrow(book)}
        >
          {borrowed ? '✓ Dipinjam' : 'Pinjam'}
        </button>
        {!book.free && (
          <button type="button" className="btn btn-primary" onClick={() => onBuy(book)}>
            {inOrders ? '✓ Di Pesanan Saya' : 'Beli'}
          </button>
        )}
      </div>
    </article>
  );
}

export default function ProductsPage({ onOpenBook, onToast, onNavigate }) {
  const { addToCart, inCart, addBook, isBorrowed } = useBorrow();
  const { user } = useAuth();
  const [books, setBooks] = useState([]); // buku Open Library
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const savedState = (() => {
    try { return JSON.parse(sessionStorage.getItem('perpuskita-products-state') || '{}'); }
    catch { return {}; }
  })();
  const [categoryKey, setCategoryKey] = useState(savedState.categoryKey || 'all');
  const [keyword, setKeyword] = useState(savedState.keyword || '');
  const [filter, setFilter] = useState(savedState.filter || 'semua'); // semua | gratis | berbayar
  const [sort, setSort] = useState(savedState.sort || 'relevan');
  useEffect(() => {
    try {
      sessionStorage.setItem('perpuskita-products-state',
        JSON.stringify({ categoryKey, keyword, filter, sort }));
    } catch { /* abaikan */ }
  }, [categoryKey, keyword, filter, sort]);
  const requests = useRef(null);
  if (!requests.current) requests.current = createLatestRequest();

  const [dbBooks, setDbBooks] = useState([]);
  const [overrides, setOverrides] = useState({});
  const [overrideCovers, setOverrideCovers] = useState({});
  const [dbCategories, setDbCategories] = useState([]);
  const [ratings, setRatings] = useState({});
  const [dbNote, setDbNote] = useState('');
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [favoritePending, setFavoritePending] = useState([]);

  // Chip kategori: dari tabel categories database dipetakan ke subjek
  // Open Library, ditambah kategori buku database yang belum terwakili.
  // Bila database kosong/gagal, pakai chip bawaan.
  const chips = useMemo(() => {
    const byKey = new Map();
    const addChip = (chip) => {
      const existing = byKey.get(chip.key);
      if (existing) {
        existing.dbNames = [...new Set([...existing.dbNames, ...chip.dbNames])];
      } else {
        byKey.set(chip.key, { ...chip, dbNames: [...chip.dbNames] });
      }
    };
    // Chip subjek tetap selalu tampil (termasuk Bisnis/Seni)
    // walau kategori database tidak memuatnya / katalog sebagian.
    DEFAULT_CHIPS.forEach(addChip);
    dbCategories.forEach((row) => addChip(chipForName(row.name)));
    dbBooks.forEach((book) => {
      const name = norm(book.category);
      const represented = [...byKey.values()].some(
        (chip) => chip.dbNames.includes(name)
          || (chip.subject && SUBJECT_BY_NAME[name] === chip.subject),
      );
      if (!represented) addChip(chipForName(book.category || 'Koleksi Kampus'));
    });
    return [ALL_CHIP, ...byKey.values()];
  }, [dbCategories, dbBooks]);

  const selectedChip = chips.find((chip) => chip.key === categoryKey) || ALL_CHIP;
  const selectedSubject = selectedChip.subject;

  // Bila chip terpilih hilang (mis. kategori database berubah), pindah
  // ke chip pertama yang tersedia.
  useEffect(() => {
    if (chips.length && !chips.some((chip) => chip.key === categoryKey)) {
      setCategoryKey('all');
    }
  }, [chips, categoryKey]);

  // Data database: buku posted + sampul signed, overrides, kategori, rating.
  useEffect(() => {
    let active = true;
    (async () => {
      const [posted, overrideMap, categories, reviews] = await Promise.allSettled([
        fetchPostedBooks().then((rows) => withSignedCovers(rows)),
        fetchOverrides(),
        fetchCategories(),
        fetchAllReviews(),
      ]);
      if (!active) return;
      const notes = [];
      if (posted.status === 'fulfilled') setDbBooks(posted.value);
      else notes.push('koleksi buku kampus');
      if (overrideMap.status === 'fulfilled') {
        setOverrides(overrideMap.value || {});
        // Sampul penyesuaian admin: minta URL bertanda tangan.
        const entries = Object.entries(overrideMap.value || {})
          .filter(([, ov]) => ov?.cover_url);
        const signed = await Promise.all(entries.map(async ([id, ov]) => {
          const url = await signedFileUrl(ov.cover_url).catch(() => null);
          return [id, url || (/^https?:\/\//.test(ov.cover_url) ? ov.cover_url : null)];
        }));
        if (active) {
          setOverrideCovers(Object.fromEntries(signed.filter(([, url]) => url)));
        }
      } else {
        notes.push('penyesuaian harga admin');
      }
      if (categories.status === 'fulfilled') setDbCategories(categories.value || []);
      if (reviews.status === 'fulfilled') {
        const grouped = {};
        (reviews.value || []).forEach((row) => {
          const id = String(row.book_id);
          if (!grouped[id]) grouped[id] = [];
          grouped[id].push(row);
        });
        setRatings(Object.fromEntries(
          Object.entries(grouped).map(([id, rows]) => [id, ratingSummary(rows)]),
        ));
      } else {
        notes.push('rating ulasan');
      }
      if (active && notes.length) {
        setDbNote(`Sebagian data database belum dapat dimuat (${notes.join(', ')}). Katalog Open Library tetap ditampilkan.`);
      }
    })();
    return () => { active = false; };
  }, []);

  // Status hati favorit dari database (hanya anggota yang masuk).
  useEffect(() => {
    let active = true;
    if (!user) {
      setFavoriteIds([]);
      return () => { active = false; };
    }
    fetchFavorites()
      .then((rows) => {
        if (active) setFavoriteIds(rows.map((row) => String(row.id)));
      })
      .catch((err) => {
        if (active) onToast?.(err.message || 'Favorit belum dapat dimuat.');
      });
    return () => { active = false; };
  }, [user]); // onToast hanya untuk pesan gagal muat favorit

  const load = useCallback(async () => {
    const request = requests.current.start();
    // Chip khusus kategori database tanpa padanan subjek: tidak ada
    // buku Open Library untuk chip itu, cukup buku database.
    if (!keyword && categoryKey !== 'all' && !selectedSubject) {
      setBooks([]);
      setStatus('success');
      return;
    }
    setStatus('loading');
    setBooks([]);
    try {
      let data;
      if (keyword) {
        data = await searchBooks(keyword, 24, { signal: request.signal });
      } else if (categoryKey === 'all') {
        // Semua kategori: ambil tiap subjek sekali, tandai kategorinya,
        // dedupe judul+penulis terjadi di `shown`.
        // Satu sumber katalog bersama Statistik/admin: retry
        // backoff + cache lengkap, bukan ambil sendiri-sendiri.
        const shared = await fetchSharedCatalog();
        data = shared.catalogRows.map((book) => ({ ...book, _category: book.category }));
      } else if (selectedSubject === 'science') {
        data = await searchBooks('subject:science', 24, { signal: request.signal });
      } else {
        data = await fetchBooksBySubject(selectedSubject, 24, { signal: request.signal });
      }
      if (!request.isCurrent()) return;
      setBooks(data);
      setStatus('success');
    } catch (err) {
      if (!request.isCurrent()) return;
      setErrorMsg(err.message);
      setStatus('error');
    }
  }, [keyword, selectedSubject, categoryKey, chips]);

  useEffect(() => {
    load();
    return () => requests.current.cancel();
  }, [load]);

  const shown = useMemo(() => {
    const kw = norm(keyword);
    const enrich = (book) => {
      const override = overrides[book.id] || null;
      return {
        ...book,
        sourceBook: book,
        title: override?.title_override || book.title,
        authors: book.authors || [],
        category: book.category || book._category || selectedChip.label,
        year: saneYear(book.year, book.category || book._category || selectedChip.label),
        coverSrc: overrideCovers[book.id]
          || book.coverUrl
          || book.cover
          || (book.coverId ? coverUrl(book.coverId, 'M') : null),
        override,
        // Harga akhir yang sama persis untuk kartu, Beli, dan detail.
        price: effectivePrice(book, override),
        free: isFreeBook(book, override),
      };
    };
    const visible = (book) => {
      const override = overrides[book.id];
      return !override?.hidden && !override?.deleted;
    };
    // Semua token kata kunci wajib ada di judul/penulis (AND),
    // berlaku untuk buku database DAN hasil Open Library yang
    // longgar, supaya "AUDIT-LOCAL" tidak menampilkan buku lain.
    const matchesKeyword = (book) => matchesBookSearch(
      book, keyword, overrides[book.id]?.title_override,
    );

    const dbShown = dbBooks.filter((book) => {
      if (!visible(book)) return false;
      if (kw) return matchesKeyword(book);
      if (categoryKey === 'all') return true;
      const name = norm(book.category);
      return selectedChip.dbNames.includes(name)
        || (selectedChip.subject && SUBJECT_BY_NAME[name] === selectedChip.subject);
    });

    let olShown = books.filter((book) => visible(book) && matchesKeyword(book));
    if (!kw && selectedSubject === 'science') {
      olShown = [...olShown].sort((a, b) => scienceScore(b) - scienceScore(a));
    }

    // Dedupe judul+penulis; buku database didahulukan.
    const seen = new Set();
    const deduped = [];
    [...dbShown, ...olShown].forEach((book) => {
      const displayTitle = overrides[book.id]?.title_override || book.title;
      const key = `${norm(displayTitle)}|${norm((book.authors || [])[0])}`;
      if (!norm(displayTitle) || seen.has(key)) return;
      seen.add(key);
      deduped.push(enrich(book));
    });

    const filtered = deduped.filter((book) => (
      filter === 'semua' ? true : filter === 'gratis' ? book.free : !book.free
    ));

    const sorted = kw && sort === 'relevan'
      ? sortBySearchRelevance(filtered, keyword)
      : [...filtered];
    if (sort === 'harga-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sort === 'harga-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sort === 'judul') sorted.sort((a, b) => a.title.localeCompare(b.title, 'id'));
    else if (sort === 'tahun-desc') sorted.sort((a, b) => (b.year || 0) - (a.year || 0));
    return sorted;
  }, [books, dbBooks, overrides, overrideCovers, filter, sort, keyword, selectedChip, selectedSubject, categoryKey]);

  function requireLogin(action) {
    onToast?.(`Masuk atau daftar dulu untuk ${action}`);
    onNavigate?.('login');
  }

  async function toggleFavorite(book) {
    if (!user) {
      requireLogin('menandai favorit');
      return;
    }
    const id = String(book.id);
    if (favoritePending.includes(id)) return;
    const wasFavorite = favoriteIds.includes(id);
    setFavoritePending((prev) => [...prev, id]);
    setFavoriteIds((prev) => (wasFavorite ? prev.filter((f) => f !== id) : [...prev, id]));
    try {
      if (wasFavorite) {
        await removeFavorite(id);
        onToast?.('Dihapus dari favorit');
      } else {
        await addFavorite(book.sourceBook, book.override);
        onToast?.('Ditandai favorit ♥');
      }
    } catch (err) {
      setFavoriteIds((prev) => (wasFavorite ? [...prev, id] : prev.filter((f) => f !== id)));
      onToast?.(err.message || 'Favorit belum dapat disimpan. Coba lagi.');
    } finally {
      setFavoritePending((prev) => prev.filter((f) => f !== id));
    }
  }

  function borrow(book) {
    if (!user) {
      requireLogin('meminjam buku');
      return;
    }
    addBook(book);
    onToast?.(`“${book.title}” masuk Daftar Pinjam`);
  }

  function buy(book) {
    if (!user) {
      requireLogin('membeli buku');
      return;
    }
    // Teruskan harga akhir yang sama persis dengan harga di kartu.
    addToCart({ ...book, price: book.price });
    localStorage.setItem('perpuskita-dashboard-section', 'orders');
    onNavigate?.('dashboard');
  }

  return (
    <main className="container page-enter">
      <h1 className="page-title">Produk Buku</h1>
      <p className="page-subtitle">
        Berbagai buku dan e-book: yang <strong>gratis</strong> bisa langsung
        dibaca, yang <strong>berbayar</strong> bisa dibeli setelah masuk akun.
      </p>

      <SearchBar onSearch={setKeyword} initialKeyword={keyword} />
      {keyword && (
        <p className="search-note">
          Hasil pencarian untuk “{keyword}”.{' '}
          <button type="button" className="link-btn" onClick={() => setKeyword('')}>
            Kembali ke kategori
          </button>
        </p>
      )}
      {!keyword && (
        <div className="category-row" role="group" aria-label="Filter kategori">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className={`chip ${selectedChip.key === chip.key ? 'chip-active' : ''}`}
              aria-pressed={selectedChip.key === chip.key}
              onClick={() => setCategoryKey(chip.key)}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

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
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontWeight: 700,
          }}
        >
          Urutkan
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Urutkan buku"
            style={{
              padding: '0.5rem 0.8rem',
              borderRadius: '999px',
              border: '1.5px solid #d9b45b',
              background: '#0d3b2e',
              color: '#f3e9c8',
              fontWeight: 700,
              cursor: 'pointer',
              minWidth: '9.5rem',
              maxWidth: '100%',
            }}
          >
            {SORT_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>

      {dbNote && <p className="search-note" role="status">{dbNote}</p>}

      {status === 'loading' && <LoadingSkeleton />}
      {status === 'error' && <ErrorState message={errorMsg} onRetry={load} />}
      {status === 'success' && shown.length === 0 && (
        <EmptyState
          title="Tidak ada buku"
          message="Tidak ada buku yang cocok. Coba kata kunci, kategori, atau filter lain."
        />
      )}
      {(status === 'success' || status === 'error') && shown.length > 0 && (
        <>
          <p className="search-note" role="status">
            Menampilkan {shown.length} buku
            {keyword ? ` untuk “${keyword}”` : categoryKey === 'all' ? ' dari semua kategori' : ` pada kategori ${selectedChip.label}`}
            {filter === 'gratis' ? ' · filter harga: Gratis' : filter === 'berbayar' ? ' · filter harga: Berbayar' : ' · filter harga: Semua'}.
          </p>
          {/* Kolom dibatasi maks 220px (pola Favorit): hasil tunggal
              tidak melebar penuh; min() menjaga layar sempit. */}
          <section
            className="product-grid"
            style={{
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(180px, 100%), 220px))',
              justifyContent: 'start',
            }}
          >
            {shown.map((book) => (
              <ProductCard
                key={book.id}
                book={book}
                rating={ratings[String(book.id)]}
                isFavorite={favoriteIds.includes(String(book.id))}
                favoritePending={favoritePending.includes(String(book.id))}
                borrowed={isBorrowed(book.id)}
                inOrders={inCart(book.id)}
                onOpen={onOpenBook}
                onFavorite={toggleFavorite}
                onBorrow={borrow}
                onBuy={buy}
              />
            ))}
          </section>
        </>
      )}

      {user && (
        <p style={{ textAlign: 'center', margin: '1.2rem 0' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              localStorage.setItem('perpuskita-dashboard-section', 'orders');
              onNavigate?.('dashboard');
            }}
          >
            Lihat Pesanan Saya &amp; Bayar
          </button>
        </p>
      )}
    </main>
  );
}
