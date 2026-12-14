import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  root: 'dashboard/interface',
  plugins: [react(), tailwind()],
  build: { outDir: '../../dist', emptyOutDir: true, rollupOptions: { output: { manualChunks: { 'react-vendor': ['react','react-dom','react-dom/client'] } } } },
  server: { proxy: { '/api': 'http://localhost:3000', '/auth': 'http://localhost:3000' } }
});
