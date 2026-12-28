import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const page = (name: string) => fileURLToPath(new URL(`${name}.html`, import.meta.url));

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: { proxy: { '/api': 'http://127.0.0.1:4400' } },
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: { index: page('index'), bench: page('bench'), zones: page('zones') } },
  },
});
