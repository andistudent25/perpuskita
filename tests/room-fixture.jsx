import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { initLibrary } from '../src/pages/Room3DPage.jsx';
import { setMuted } from '../src/services/sounds.js';
import '../src/index.css';

function Fixture() {
  const mount = useRef(null);
  const api = useRef(null);
  const [selected, setSelected] = useState(null);
  const [aim, setAim] = useState('');
  const [position, setPosition] = useState(null);
  useEffect(() => {
    setMuted(true);
    return initLibrary(mount.current, Array.from({ length: 4 }, (_, i) => ({
      label: 'Lorong Uji ' + i, books: [],
    })), [
      { id: 'fixture', title: 'Buku Uji Rak', custom: true, shelf: 'programming' },
    ], {
      onSelect: setSelected, onAim: setAim, onPos: setPosition, onZone() {}, onAdmin() {}, onTourEnd() {},
    }, api, { initialPose: { position: [-8.4, 1.65, 4.3], yaw: Math.PI / 2, pitch: -0.44 } });
  }, []);
  return <>
    <div ref={mount} tabIndex={0} role="region" aria-label="Ruang uji" style={{ width: 'min(100%, 900px)' }} />
    <div>
      {['left', 'forward', 'right', 'back'].map(direction =>
        <button key={direction} data-move={direction}>{direction}</button>)}
      <button onClick={() => {
        const target = mount.current.parentElement.querySelector('[data-move="forward"]');
        target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
        setTimeout(() => target.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' })), 5000);
      }}>Simulasikan sentuhan maju</button>
    </div>
    <p>Posisi: {position ? `${position.x.toFixed(2)}, ${position.z.toFixed(2)}` : 'memuat'}</p>
    <p role="status">{aim}</p>
    <button onClick={() => api.current?.interact()}>Ambil</button>
    {selected && <div role="dialog" aria-label="Buku di tangan">
      <p>{selected.title}</p>
      <button onClick={() => { api.current?.returnBook(); setSelected(null); }}>Kembalikan ke Rak</button>
    </div>}
  </>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
