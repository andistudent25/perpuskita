// ============================================================
// components/Bookshelf.jsx — rak buku sungguhan (lemari kayu)
// di beranda: rangka kayu dengan panel samping & belakang,
// tiga tingkat papan rak, buku berdiri dengan ketebalan dan
// tinggi berbeda-beda, ada buku miring bersandar, tumpukan
// buku rebah, dan tanaman hias. Hover menarik buku keluar,
// klik membuka halaman detail. Murni CSS, tanpa library.
// ============================================================

const SPINE_COLORS = [
  '#1d6f5c', '#b3261e', '#274690', '#7b4b94', '#c46a1b',
  '#0f766e', '#9d2c4a', '#3f6212', '#1e40af', '#92400e',
  '#6d28d9', '#065f46', '#a16207', '#155e75', '#831843',
  '#365314', '#7c2d12', '#312e81', '#134e4a', '#713f12',
  '#581c87', '#7f1d1d', '#164e63', '#3b0764',
];

// Ukuran buku dibuat bervariasi tapi tetap (deterministik dari
// urutan) supaya rak terlihat alami dan tidak berubah-ubah.
function bookSize(i) {
  return {
    width: 46 + ((i * 13) % 24), // tebal punggung 46–69px
    height: 172 + ((i * 29) % 52), // tinggi 172–223px
  };
}

function ShelfBook({ book, index, onOpenDetail, leaning = false }) {
  const { width, height } = bookSize(index);
  return (
    <button
      type="button"
      className={`case-book ${leaning ? 'case-book-leaning' : ''}`}
      style={{
        '--spine': SPINE_COLORS[index % SPINE_COLORS.length],
        '--i': index,
        width: `${width}px`,
        height: `${height}px`,
      }}
      onClick={() => onOpenDetail(book)}
      aria-label={`Lihat detail ${book.title}`}
      title={book.title}
    >
      <span className="case-book-band" aria-hidden="true" />
      <span className="case-book-title">{book.title}</span>
      <span className="case-book-author">{book.authors[0] || 'Anonim'}</span>
      <span className="case-book-band" aria-hidden="true" />
    </button>
  );
}

export default function Bookshelf({ books, onOpenDetail }) {
  if (books.length === 0) return null;

  // Bagi buku ke tiga tingkat rak.
  const rows = [books.slice(0, 8), books.slice(8, 16), books.slice(16, 24)]
    .filter((row) => row.length > 0);

  return (
    <section className="shelf-section" aria-label="Rak buku perpustakaan">
      <h2 className="shelf-title">Katalog Buku</h2>
      <p className="shelf-subtitle">
        Semua buku di rak ini bisa dipinjam. Arahkan kursor untuk menarik buku keluar,
        klik punggungnya untuk membuka detail dan membaca isinya.
      </p>

      <div className="bookcase">
        <div className="bookcase-top" aria-hidden="true" />
        {rows.map((row, rowIndex) => (
          <div className="bookcase-row" key={rowIndex}>
            <div className="bookcase-books">
              {row.map((book, i) => {
                const index = rowIndex * 8 + i;
                const isLast = i === row.length - 1;
                return (
                  <ShelfBook
                    key={book.id}
                    book={book}
                    index={index}
                    onOpenDetail={onOpenDetail}
                    // Buku terakhir tiap tingkat miring bersandar,
                    // seperti rak yang tidak penuh.
                    leaning={isLast && row.length > 4}
                  />
                );
              })}

              {/* Hiasan per tingkat supaya rak terasa hidup */}
              {rowIndex === 0 && (
                <span className="case-decor case-plant" aria-hidden="true">🪴</span>
              )}
              {rowIndex === 1 && (
                <span className="case-stack" aria-hidden="true">
                  <span className="case-stack-book" style={{ '--spine': '#274690' }} />
                  <span className="case-stack-book" style={{ '--spine': '#b3261e' }} />
                  <span className="case-stack-book" style={{ '--spine': '#1d6f5c' }} />
                </span>
              )}
              {rowIndex === 2 && (
                <span className="case-decor case-clock" aria-hidden="true">🕰️</span>
              )}
            </div>
            <div className="bookcase-plank" aria-hidden="true" />
          </div>
        ))}
        <div className="bookcase-feet" aria-hidden="true">
          <span /><span />
        </div>
      </div>
    </section>
  );
}
