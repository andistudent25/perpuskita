import React from 'react';
import { createRoot } from 'react-dom/client';
import QrLink from '../src/components/QrLink.jsx';
import '../src/index.css';
createRoot(document.getElementById('root')).render(
  <QrLink url={window.location.origin} imageUrl="data:image/png;base64,invalid" />
);
