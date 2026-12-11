import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 2048,
  },
  server: {
    host: true,
    port: 5173,
  },
});
