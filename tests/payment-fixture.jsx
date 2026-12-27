import React from 'react';
import { createRoot } from 'react-dom/client';
import CartPage from '../src/pages/CartPage.jsx';
import Room3DPage from '../src/pages/Room3DPage.jsx';
import '../src/index.css';
const props = { onNavigate() {}, onToast() {} };
createRoot(document.getElementById('root')).render(
  new URLSearchParams(location.search).has('room') ? <Room3DPage {...props} /> : <CartPage {...props} />
);
