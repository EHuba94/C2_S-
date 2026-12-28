import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';

const root = new URL('../../../', import.meta.url);

export function createServer() {
  const app = Fastify();
  app.register(fastifyStatic, {
    root: fileURLToPath(new URL('apps/web/dist/', root)),
    extensions: ['html'],
  });
  // Read on every request, so the map source can be changed without rebuilding.
  app.get('/api/map-config', async () =>
    JSON.parse(await readFile(new URL('config/map.json', root), 'utf8')),
  );
  return app;
}
