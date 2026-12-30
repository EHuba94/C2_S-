import { cpSync, rmSync } from 'node:fs';
import { createServer } from '../apps/server/src/server';

// Tests save scenarios and runs, so they work on a fresh copy of the test data. A server holds
// one run at a time, so test files that start runs each have their own.
rmSync('e2e/.data', { recursive: true, force: true });
for (const port of process.argv.slice(2)) {
  cpSync('e2e/data', `e2e/.data/${port}`, { recursive: true });
  await createServer({ dataDir: `e2e/.data/${port}` }).listen({
    port: Number(port),
    host: '127.0.0.1',
  });
}
