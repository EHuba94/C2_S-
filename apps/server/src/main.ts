import { createServer } from './server';

const port = Number(process.env.PORT ?? 4400);

try {
  // Local machine only. Opening it to the network will be an explicit option (plan section 5.2).
  const address = await createServer(process.env.DATA_DIR).listen({ port, host: '127.0.0.1' });
  console.log(`\nC2 simulation is running. Open ${address} in Chrome or Edge.\n`);
} catch (error) {
  const inUse = (error as NodeJS.ErrnoException).code === 'EADDRINUSE';
  console.error(inUse ? `Port ${port} is already in use. Set PORT to another number.` : error);
  process.exit(1);
}
