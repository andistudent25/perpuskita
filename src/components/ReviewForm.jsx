import { useRef, useState } from 'react';
import RatingPicker from './RatingPicker.jsx';
import { isValidReviewRating } from '../utils/reviewRating.js';

// Form ulasan: onSubmit menyimpan ke database (addReview di db.js).
// Pesan error dari database diteruskan apa adanya (Bahasa Indonesia),
// bukan ditelan jadi pesan umum yang menyesatkan.
export default function ReviewForm({ onSubmit }) {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const busy = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (busy.current) return;
    if (!isValidReviewRating(stars)) {
      setMessage('Pilih rating 1 sampai 5 bintang.');
      return;
    }
    busy.current = true;
    setPending(true);
    setMessage('');
    try {
      await onSubmit({ stars, comment: comment.trim() });
      setComment('');
      setStars(5);
    } catch (err) {
      setMessage(err?.message || 'Ulasan belum dapat dikirim. Silakan coba lagi.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form className="review-form" onSubmit={submit}>
      <h3>Tulis Ulasanmu</h3>
      <RatingPicker value={stars} onChange={setStars} disabled={pending} />
      <label>
        Komentar ulasan
        <textarea
          rows="3"
          value={comment}
          disabled={pending}
          maxLength={2000}
          placeholder="Bagaimana pendapatmu tentang buku ini?"
          onChange={(event) => setComment(event.target.value)}
        />
      </label>
      {message && <p className="form-error" role="alert">{message}</p>}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? 'Mengirim…' : 'Kirim Ulasan'}
      </button>
    </form>
  );
}
