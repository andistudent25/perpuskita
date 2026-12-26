import { lazy, Suspense, useEffect, useState } from 'react';
import { decodeBookId } from '../utils/catalog.js';
import { readCachedBook, resolveBookDetail } from '../utils/bookResolver.js';
import { fetchBookDetail } from '../services/api.js';

const BookDetailPage = lazy(() => import('./BookDetailPage.jsx'));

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

  useEffect(() => {
    if (book) return;
    let active = true;
    const controller = new AbortController();
    setStatus('loading');
    resolveBookDetail(id, fetchBookDetail, { signal: controller.signal }).then(result => {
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

  if (book) return <Suspense fallback={<main className="container">Memuat detail…</main>}>
    <BookDetailPage book={{ ...book, authors: book.authors || [] }} initialDetail={resolvedDetail} onBack={onBack} onNavigate={onNavigate} onToast={onToast} />
  </Suspense>;
  return <main className="container page-enter" aria-live="polite">
    <h1>{status === 'loading' ? 'Memuat detail buku…' : status === 'error' ? 'Detail gagal dimuat' : 'Buku tidak ditemukan'}</h1>
    {status === 'error' && <button className="btn btn-primary" onClick={() => retry(n => n + 1)}>Coba lagi</button>}
    <button className="btn btn-ghost" onClick={() => onNavigate('cart')}>Kembali ke Katalog</button>
  </main>;
}
