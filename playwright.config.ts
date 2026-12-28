import { defineConfig } from '@playwright/test';

const port = 4499;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1200, height: 800 } },
  webServer: {
    command: 'npm start',
    env: { PORT: String(port), DATA_DIR: 'e2e/data' },
    url: `http://127.0.0.1:${port}/`,
  },
});
