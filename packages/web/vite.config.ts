import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: '/play/',
  root: __dirname,
  resolve: {
    alias: {
      // Ensure shared and game packages resolve correctly in the monorepo
    },
  },
  server: {
    port: 3000,
    open: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
    sourcemap: true,
    rollupOptions: {
      input: resolve(__dirname, 'index.html'),
    },
  },
});
