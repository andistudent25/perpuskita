// components/Stars.jsx — tampilan bintang rating 1-5.
export default function Stars({ rating, count, size = '1rem' }) {
  const full = Math.round(rating);
  return (
    <span className="stars" style={{ fontSize: size }}
      aria-label={`Rating ${rating.toFixed(1)} dari 5`}>
      <span className="stars-on">{'★'.repeat(full)}</span>
      <span className="stars-off">{'☆'.repeat(5 - full)}</span>
      <span className="stars-num">
        {rating.toFixed(1)}
      </span>
    </span>
  );
}
