// ============================================================
// components/Recommendations.jsx — rekomendasi cerdas.
// Berdasarkan buku terakhir di Daftar Pinjam, cari buku lain
// dari penulis yang sama lewat API, lalu tampilkan yang belum
// ada di daftar. Kalau daftar kosong, komponen tidak tampil.
// ============================================================
import { useEffect, useState } from 'react';
import { coverUrl, searchBooks } from '../services/api.js';
import { useBorrow } from '../context/BorrowContext.jsx';

export default function Recommendations({ onOpenBook }) {
  const { items } = useBorrow();
  const [recs, setRecs] = useState([]);
  const last = items[items.length - 1];

  useEffect(() => {
    if (!last) {
      setRecs([]);
      return;
    }
    let cancelled = false;
    const keyword = last.authors[0] || last.title.split(' ').slice(0, 2).join(' ');
    searchBooks(keyword, 12)
      .then((data) => {
        if (cancelled) return;
        setRecs(data.filter((b) => !items.some((i) => i.id === b.id)).slice(0, 6));
      })
      .catch(() => {
        if (!cancelled) setRecs([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.id]);

  if (!last || recs.length === 0) return null;

  return (
    <section className="recs" aria-label="Rekomendasi buku">
      <h2>Karena kamu meminjam “{last.title}” 💡</h2>
      <div className="recs-row">
        {recs.map((book, i) => (
          <button
            key={book.id}
            type="button"
            className="rec-card"
            style={{ '--i': i }}
            onClick={() => onOpenBook(book)}
          >
            {coverUrl(book.coverId, 'M') ? (
              <img src={coverUrl(book.coverId, 'M')} alt="" className="rec-cover" loading="lazy" />
            ) : (
              <span className="rec-cover rec-cover-empty" aria-hidden="true"></span>
            )}
            <strong>{book.title}</strong>
            <span>{book.authors.join(', ') || 'Penulis tidak diketahui'}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
