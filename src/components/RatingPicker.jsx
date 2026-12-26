export default function RatingPicker({ value, onChange, disabled = false }) {
  return (
    <div className="review-pick" role="group" aria-label="Pilih bintang">
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button" disabled={disabled}
          className={n <= value ? 'picked' : ''}
          aria-label={`Beri rating ${n} dari 5 bintang`}
          aria-pressed={n === value} onClick={() => onChange(n)}>★</button>
      ))}
    </div>
  );
}
