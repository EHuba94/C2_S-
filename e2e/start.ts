import { cpSync, rmSync } from 'node:fs';

// Tests save scenarios and runs, so they work on a fresh copy of the test data.
rmSync('e2e/.data', { recursive: true, force: true });
cpSync('e2e/data', 'e2e/.data', { recursive: true });
process.env.DATA_DIR = 'e2e/.data';
await import('../apps/server/src/main');
