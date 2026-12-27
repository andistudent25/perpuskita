import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import DashboardPage from '../src/pages/DashboardPage.jsx';
import '../src/index.css';
function Fixture() {
  const [message, setMessage] = useState('');
  return <>
    <DashboardPage onNavigate={() => {}} onToast={setMessage} theme="dark" onToggleTheme={() => {}} />
    <div role="status" className="fixture-status">{message}</div>
  </>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
