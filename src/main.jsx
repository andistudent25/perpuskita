// main.jsx — titik masuk aplikasi: render <ErrorBoundary><App /></ErrorBoundary> ke elemen #root
// di index.html. StrictMode membantu menemukan bug saat development.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
);

// Service worker lama dimatikan: chunk lama bikin layar hitam sesudah deploy.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
}
