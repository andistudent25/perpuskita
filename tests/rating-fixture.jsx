import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import RatingPicker from '../src/components/RatingPicker.jsx';
import '../src/index.css';

function Fixture() {
  const [rating, setRating] = useState(0);
  const [disabled, setDisabled] = useState(false);
  return <main className="container">
    <h1>Uji rating lokal</h1>
    <RatingPicker value={rating} onChange={setRating} disabled={disabled} />
    <p role="status">Rating {rating}</p>
    <button type="button" onClick={() => setDisabled(v => !v)}>Ubah status nonaktif</button>
  </main>;
}

createRoot(document.getElementById('root')).render(<Fixture />);
