import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Konfigurasi Vite: plugin React saja, port dev server default 5173.
export default defineConfig({
  plugins: [react()],
});
