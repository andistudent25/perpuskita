// pages/DetailRoute.jsx — menyelesaikan id buku dari URL detail.
// Buku database (id "db-*") diambil dari Supabase, TIDAK PERNAH
// di-fetch ke Open Library; hanya id katalog "/works/OL…W" yang
// boleh ke Open Library (dijaga resolveBookDetail).
import { lazy, Suspense, useEffect, useState } from 'react';
import { decodeBookId } from '../utils/catalog.js';
import { readCachedBook, resolveBookDetail } from '../utils/bookResolver.js';
import { fetchBookDetail } from '../services/api.js';
import { fetchAllBooks, fetchPostedBooks, signedFileUrl } from '../services/db.js';

const BookDetailPage = lazy(() => import('./BookDetailPage.jsx'));

async function withSignedCover(book) {
  if (!book || book.coverUrl || !book.coverPath) return book;
  const coverUrl = await signedFileUrl(book.coverPath).catch(() => null);
  return coverUrl ? { ...book, coverUrl } : book;
}

async function fetchDbBook(id) {
  const posted = await fetchPostedBooks();
  let found = posted.find((b) => b.id === id) || null;
  if (!found) {
    // Buku sendiri yang belum terbit / buku admin: coba daftar penuh.
    // RLS boleh menolak untuk tamu/user lain -> jujur "tidak ditemukan".
    try {
      const all = await fetchAllBooks();
      found = all.find((b) => b.id === id) || null;
    } catch { found = null; }
  }
  return found ? withSignedCover(found) : null;
}

export default function DetailRoute({ encodedId, selectedBook, onBack, onNavigate, onToast }) {
  const id = decodeBookId(encodedId);
  const initial = () => {
    try {
      return readCachedBook(id, selectedBook, sessionStorage, localStorage);
    } catch { return null; }
  };
  const [book, setBook] = useState(initial);
  const [resolvedDetail, setResolvedDetail] = useState(null);
  const [status, setStatus] = useState(book ? 'ready' : 'loading');
  const [attempt, retry] = useState(0);

  // Sampul buku DB dari cache mungkin belum punya signed URL.
  useEffect(() => {
    if (!book || book.coverUrl || !book.coverPath) return undefined;
    let active = true;
    withSignedCover(book).then((signed) => { if (active && signed !== book) setBook(signed); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id]);

  useEffect(() => {
    if (book) return undefined;
    let active = true;
    const controller = new AbortController();
    setStatus('loading');
    const load = id.startsWith('db-')
      ? fetchDbBook(id).then((found) => (found
        ? { status: 'ready', book: found }
        : { status: 'missing' }))
      : resolveBookDetail(id, fetchBookDetail, { signal: controller.signal });
    load.then((result) => {
      if (!active) return;
      if (result.status === 'ready') {
        setResolvedDetail(result.book);
        setBook({ ...result.book, authors: result.book.authors || [] });
      }
      setStatus(result.status);
    }).catch(() => {
      if (active) setStatus('error');
    });
    return () => { active = false; controller.abort(); };
  }, [id, book, attempt]);

  if (book) {
    return (
      <Suspense fallback={<main className="container">Memuat detail…</main>}>
        <BookDetailPage
          book={{ ...book, authors: book.authors || [] }}
          initialDetail={resolvedDetail}
          onBack={onBack}
          onNavigate={onNavigate}
          onToast={onToast}
        />
      </Suspense>
    );
  }
  return (
    <main className="container page-enter" aria-live="polite">
      <h1>{status === 'loading' ? 'Memuat detail buku…' : status === 'error' ? 'Detail gagal dimuat' : 'Buku tidak ditemukan'}</h1>
      {status === 'missing' && <p>Buku ini tidak ada atau belum diterbitkan admin.</p>}
      {status === 'error' && (
        <button type="button" className="btn btn-primary" onClick={() => retry((n) => n + 1)}>Coba lagi</button>
      )}
      <button type="button" className="btn btn-ghost" onClick={() => onNavigate('cart')}>Kembali ke Produk</button>
    </main>
  );
}
