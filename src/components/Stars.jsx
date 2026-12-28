// components/Stars.jsx — tampilan bintang rating 1-5 dari ulasan asli.
// Tanpa ulasan: tampilkan teks jujur, bukan angka karangan.
export default function Stars({ rating, count = 0, size = '1rem' }) {
  const value = Number(rating);
  if (!Number.isFinite(value) || value <= 0 || !count) {
    return (
      <span className="stars" style={{ fontSize: size }}>
        <span className="stars-num">Belum ada ulasan</span>
      </span>
    );
  }
  const clamped = Math.min(5, Math.max(0, value));
  const full = Math.round(clamped);
  return (
    <span
      className="stars"
      style={{ fontSize: size }}
      aria-label={`Rating ${clamped.toFixed(1)} dari 5`}
    >
      <span className="stars-on" aria-hidden="true">{'★'.repeat(full)}</span>
      <span className="stars-off" aria-hidden="true">{'☆'.repeat(5 - full)}</span>
      <span className="stars-num">{clamped.toFixed(1)}</span>
    </span>
  );
}
