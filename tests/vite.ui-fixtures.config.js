import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const fixture = name => fileURLToPath(new URL('./fixtures/' + name, import.meta.url));
export default defineConfig({
  optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom/client', 'three'] },
  plugins: [{
    name: 'proposal-fixture-only',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/pages/Room3DPage.jsx')) {
        return code.replace('}, apiRef);', `}, apiRef, { initialPose: new URLSearchParams(location.search).get('pose') === 'desk'
          ? { position: [8, 1.65, 13.5], yaw: 0, pitch: 0 }
          : new URLSearchParams(location.search).has('pose')
          ? { position: [-8.4, 1.65, 4.3], yaw: Math.PI / 2, pitch: -0.44 } : undefined });`);
      }
    },
    resolveId(source, importer) {
      if (importer?.endsWith('/pages/AdminDashboard.jsx') && source === '../services/api.js') return fixture('admin-api.js');
      if (importer?.endsWith('/pages/CartPage.jsx') && source === '../services/api.js') return fixture('payment-api.js');
      if (importer?.endsWith('/pages/StatsPage.jsx') && source === '../services/api.js') return fixture('stats-api.js');
      if (importer?.endsWith('/pages/Room3DPage.jsx') && source === '../services/api.js') return fixture('room-api.js');
      if (importer?.endsWith('/pages/ProductsPage.jsx')) {
        if (source === '../services/api.js') return fixture('catalog-api.js');
        if (source === '../services/store.js') return fixture('catalog-store.js');
        if (source === '../services/reviews.js') return fixture('catalog-reviews.js');
      }
      if (!importer?.endsWith('/pages/ProposalPage.jsx')) return;
      if (source === '../services/api.js') return fixture('proposal-api.js');
      if (source === '../services/store.js') return fixture('proposal-store.js');
    },
  }, react()],
  resolve: { alias: [
    { find: /.*\/context\/AuthContext\.jsx$/, replacement: fixture('auth-ui.jsx') },
    { find: /.*\/context\/BorrowContext\.jsx$/, replacement: fixture('borrow-ui.jsx') },
    { find: /.*\/services\/supabase\.js$/, replacement: fixture('no-backend.js') },
  ] },
});
