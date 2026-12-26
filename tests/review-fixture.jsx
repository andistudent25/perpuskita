import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ReviewForm from '../src/components/ReviewForm.jsx';
import '../src/index.css';

function Fixture() {
  const [fail, setFail] = useState(false);
  const [result, setResult] = useState('');
  const [touchLog, setTouchLog] = useState([]);
  const form = useRef(null);
  function simulateTouch() {
    const button = form.current.querySelectorAll('.review-pick button')[2];
    if (!button || button.disabled) return;
    setTouchLog([]);
    const rect = button.getBoundingClientRect();
    const point = { clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2 };
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', ...point }));
    if (typeof Touch === 'function' && typeof TouchEvent === 'function') {
      const touch = new Touch({ identifier: 1, target: button, ...point });
      button.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch], changedTouches: [touch] }));
      button.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch] }));
    }
    button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', ...point }));
    // Synthetic events do not generate a native click. Emulate the resulting click explicitly.
    button.click();
  }
  async function submit({ stars, comment }) {
    await new Promise(resolve => setTimeout(resolve, 300));
    if (fail) throw new Error('Mock gagal');
    setResult(`MOCK berhasil: ${stars} bintang, ${comment}`);
  }
  return <main className="container narrow">
    <h1>MOCK ulasan lokal</h1>
    <label><input type="checkbox" checked={fail} onChange={e => setFail(e.target.checked)} /> Simulasikan gagal</label>
    <button type="button" onClick={simulateTouch}>Simulasikan sentuhan bintang 3</button>
    <div ref={form}
      onPointerDownCapture={e => setTouchLog(v => [...v, `pointerdown:${e.pointerType}`])}
      onTouchStartCapture={() => setTouchLog(v => [...v, 'touchstart'])}
      onClickCapture={() => setTouchLog(v => [...v, 'click'])}>
      <ReviewForm onSubmit={submit} />
    </div>
    <p data-testid="touch-log">{touchLog.join(', ')}</p>
    <p role="status">{result}</p>
  </main>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
