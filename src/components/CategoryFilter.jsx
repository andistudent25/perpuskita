// ============================================================
// components/CategoryFilter.jsx — tombol kategori (chip).
// Kategori aktif ditandai; klik kategori memuat buku subjek itu
// dari API. Chip punya animasi hover & aktif yang halus.
// ============================================================

export const CATEGORIES = [
  { subject: 'programming', label: 'Pemrograman' },
  { subject: 'science', label: 'Sains' },
  { subject: 'history', label: 'Sejarah' },
  { subject: 'fiction', label: 'Fiksi' },
  { subject: 'business', label: 'Bisnis' },
  { subject: 'art', label: 'Seni' },
];

export default function CategoryFilter({ active, onSelect }) {
  return (
    <div className="category-row" role="group" aria-label="Filter kategori">
      {CATEGORIES.map((cat) => (
        <button
          key={cat.subject}
          type="button"
          className={`chip ${active === cat.subject ? 'chip-active' : ''}`}
          aria-pressed={active === cat.subject}
          onClick={() => onSelect(cat.subject)}
        >
          {cat.label}
        </button>
      ))}
    </div>
  );
}
