import { defineConfig } from '@playwright/test';

const port = 4499;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1200, height: 800 } },
  webServer: {
    command: 'npm run build && npx tsx e2e/start.ts',
    env: { PORT: String(port) },
    url: `http://127.0.0.1:${port}/`,
  },
});
