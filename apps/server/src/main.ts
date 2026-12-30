import { networkInterfaces } from 'node:os';
import { createServer } from './server';

const port = Number(process.env.PORT ?? 4400);
const networkSignals = process.argv.includes('--network-signals');

try {
  // Only this computer can connect, unless signals from the network are asked for. Even then,
  // everything except the signal addresses stays closed to other computers.
  const app = createServer({ dataDir: process.env.DATA_DIR, networkSignals });
  await app.listen({ port, host: networkSignals ? '0.0.0.0' : '127.0.0.1' });
  console.log(`\nC2 simulation is running. Open http://127.0.0.1:${port} in Chrome or Edge.\n`);
  if (networkSignals) {
    const addresses = Object.values(networkInterfaces())
      .flatMap((list) => list ?? [])
      .filter(({ family, internal }) => family === 'IPv4' && !internal)
      .map(({ address }) => `  http://${address}:${port}/api/signals`);
    console.log(`Other computers can send signals to:\n${addresses.join('\n')}\n`);
  }
} catch (error) {
  const inUse = (error as NodeJS.ErrnoException).code === 'EADDRINUSE';
  console.error(inUse ? `Port ${port} is already in use. Set PORT to another number.` : error);
  process.exit(1);
}
