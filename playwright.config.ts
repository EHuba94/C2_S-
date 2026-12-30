import { defineConfig } from '@playwright/test';
import { ADDRESS, PORTS } from './e2e/ports';

// The main server starts last, because its address shows that all are ready.
const { main, ...others } = PORTS;
const ports = [...Object.values(others), main].join(' ');

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: ADDRESS.main, viewport: { width: 1200, height: 800 } },
  projects: [
    { name: 'main', testIgnore: 'signal-delay.spec.ts' },
    // Measures time, so it runs alone after the others.
    { name: 'timing', testMatch: 'signal-delay.spec.ts', dependencies: ['main'] },
  ],
  webServer: {
    command: `npm run build && npx tsx e2e/start.ts ${ports}`,
    url: `${ADDRESS.main}/`,
  },
});
