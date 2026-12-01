import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/attendance/',
  plugins: [react()],
  server: {
    host: true,
    port: 3001,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
