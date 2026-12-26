import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import ProposalPage from '../src/pages/ProposalPage.jsx';
import '../src/index.css';

function Fixture() {
  const [mode, setMode] = useState('success');
  return <><label>Respons mock <select value={mode} onChange={event => {
    setMode(event.target.value);
    sessionStorage.setItem('proposal-fixture-mode', event.target.value);
  }}><option value="success">Sukses</option><option value="fail">Gagal</option></select></label>
  <ProposalPage onToast={() => {}} /></>;
}
sessionStorage.setItem('proposal-fixture-mode', 'success');
createRoot(document.getElementById('root')).render(<Fixture />);
