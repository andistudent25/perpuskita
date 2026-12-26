import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const fixture = name => fileURLToPath(new URL('./fixtures/' + name, import.meta.url));
export default defineConfig({
  optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom/client', 'three'] },
  plugins: [{
    name: 'proposal-fixture-only',
    enforce: 'pre',
    resolveId(source, importer) {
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
