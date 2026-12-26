import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BookReader } from '../src/components/Book3D.jsx';
import '../src/index.css';

function Fixture() {
  const [short, setShort] = useState(false);
  const description = short ? 'Teks pendek pengganti.' :
    Array.from({length: 180}, (_, i) => `Paragraf ${i + 1} berisi contoh bacaan panjang untuk menguji pembagian lembar dan keterbacaan.`).join(' ') + ' AKHIR BUKU UJI';
  return <main className="container narrow">
    <h1>MOCK pembaca lokal</h1>
    <button type="button" onClick={() => setShort(v => !v)}>Ganti panjang teks</button>
    <BookReader book={{id:'fixture-reader', title:'Buku Uji', authors:['Penulis Uji']}}
      description={description} member autoOpen />
  </main>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
