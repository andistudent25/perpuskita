// ============================================================
// components/BookCard.jsx — satu kartu buku di daftar.
// Animasi: kartu muncul bergantian (staggered fade-up, diatur
// lewat variabel --i), hover terangkat, sampul sedikit membesar.
// ============================================================
import { coverUrl } from '../services/api.js';
import { useBorrow } from '../context/BorrowContext.jsx';

export default function BookCard({ book, index, onOpen, onToast }) {
  const { addBook, isBorrowed } = useBorrow();
  const borrowed = isBorrowed(book.id);
  const cover = coverUrl(book.coverId, 'M');

  function handleBorrow() {
    addBook(book);
    onToast(`"${book.title}" ditambah ke Daftar Pinjam`);
  }

  return (
    <article className="book-card" style={{ '--i': index }}>
      <button
        type="button"
        className="book-cover-wrap"
        onClick={() => onOpen(book)}
        aria-label={`Lihat detail ${book.title}`}
      >
        {cover ? (
          <img className="book-cover" src={cover} alt={`Sampul ${book.title}`} loading="lazy" />
        ) : (
          <span className="book-cover book-cover-empty" aria-hidden="true"></span>
        )}
      </button>
      <div className="book-body">
        <h3 className="book-title">{book.title}</h3>
        <p className="book-author">
          {book.authors.length > 0 ? book.authors.join(', ') : 'Penulis tidak diketahui'}
        </p>
        <p className="book-meta">
          {book.year ? `Terbit ${book.year}` : 'Tahun tidak diketahui'}
          {book.pages ? ` · ${book.pages} hlm` : ''}
        </p>
        <div className="book-actions">
          <button type="button" className="btn btn-ghost" onClick={() => onOpen(book)}>
            Detail
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleBorrow}
            disabled={borrowed}
          >
            {borrowed ? '✓ Di Daftar' : '+ Pinjam'}
          </button>
        </div>
      </div>
    </article>
  );
}
