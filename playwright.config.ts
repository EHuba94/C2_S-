import { defineConfig } from '@playwright/test';
import { ADDRESS, PORTS } from './e2e/ports';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: ADDRESS.main, viewport: { width: 1200, height: 800 } },
  webServer: {
    command: `npm run build && npx tsx e2e/start.ts ${PORTS.interventions} ${PORTS.workstation} ${PORTS.main}`,
    // The last one to start.
    url: `${ADDRESS.main}/`,
  },
});
