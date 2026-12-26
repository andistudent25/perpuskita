import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import StatsPage from '../src/pages/StatsPage.jsx';
import '../src/index.css';
sessionStorage.setItem('stats-fixture-mode', 'partial');
function Fixture() {
  const [mode, setMode] = useState('partial');
  return <><label>Mode mock <select value={mode} onChange={e => {
    sessionStorage.setItem('stats-fixture-mode', e.target.value);
    setMode(e.target.value);
  }}>{['partial', 'empty', 'fail', 'success'].map(m => <option key={m}>{m}</option>)}</select></label>
  <StatsPage key={mode} /></>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
