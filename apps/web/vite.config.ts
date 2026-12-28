import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const page = (name: string) => fileURLToPath(new URL(`${name}.html`, import.meta.url));

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:4400',
      '/ws': { target: 'ws://127.0.0.1:4400', ws: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: Object.fromEntries(
        ['index', 'researcher', 'participant', 'editor', 'bench'].map((name) => [name, page(name)]),
      ),
    },
  },
});
