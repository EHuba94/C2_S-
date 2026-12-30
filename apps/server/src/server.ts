import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { parseScenario } from '@c2/core';
import Fastify, { type FastifyError } from 'fastify';
import { ZodError } from 'zod';
import { registerMapAreas } from './mapAreas';
import { RunController } from './run/RunController';
import { createScenario, listScenarios, loadScenario, replaceScenario } from './scenarios';
import { registerSignals, SIGNAL_PATHS } from './signals';
import { softwareVersion } from './version';

const root = fileURLToPath(new URL('../../../', import.meta.url));

/** True for page addresses of this computer, on any port. */
const isLocal = (url: string) =>
  URL.canParse(url) && ['127.0.0.1', 'localhost'].includes(new URL(url).hostname);

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

interface ServerOptions {
  dataDir?: string;
  /** Accept signals, and nothing else, from other computers. */
  networkSignals?: boolean;
}

export function createServer({
  dataDir = join(root, 'data'),
  networkSignals = false,
}: ServerOptions = {}) {
  const app = Fastify({ bodyLimit: 10 * 1024 * 1024 });
  const scenariosDir = resolve(dataDir, 'scenarios');
  const controller = new RunController(resolve(dataDir), softwareVersion(root));
  app.addHook('onClose', () => controller.close());

  // Any website open on this computer could otherwise reach the server and control a run.
  app.addHook('onRequest', async (request, reply) => {
    const { host, origin } = request.headers;
    const isSignal = SIGNAL_PATHS.includes(request.url.split('?')[0]!);
    const fromHere = LOOPBACK.includes(request.ip) && isLocal(`http://${host}`);
    const allowed = fromHere || (networkSignals && isSignal);
    if (!allowed || (origin !== undefined && !isLocal(origin))) {
      return reply.code(403).send('Only pages from this computer are allowed');
    }
  });

  app.register(fastifyStatic, { root: join(root, 'apps/web/dist'), extensions: ['html'] });
  app.register(fastifyWebsocket);
  app.register(async (routes) => {
    routes.get('/ws/researcher', { websocket: true }, (ws) => controller.addResearcher(ws));
    routes.get('/ws/participant', { websocket: true }, (ws) => controller.addParticipant(ws));
  });

  // Read on every request, so the map source can be changed without rebuilding.
  app.get('/api/map-config', async () =>
    JSON.parse(await readFile(join(root, 'config/map.json'), 'utf8')),
  );
  app.setErrorHandler((error: FastifyError, _, reply) =>
    reply
      .code(error instanceof ZodError ? 400 : (error.statusCode ?? 500))
      .send({ problems: [error.message] }),
  );
  registerSignals(app, (signal) => controller.signal(signal));
  registerMapAreas(app, resolve(dataDir, 'maps'));

  app.get('/api/scenarios', () => listScenarios(scenariosDir));
  app.get<{ Params: { file: string } }>('/api/scenarios/:file', (request) =>
    loadScenario(scenariosDir, request.params.file),
  );
  app.post('/api/scenarios', async (request, reply) => {
    const result = parseScenario(request.body);
    if (!result.ok) return reply.code(400).send(result);
    return { file: await createScenario(scenariosDir, result.scenario) };
  });
  app.put<{ Params: { file: string } }>('/api/scenarios/:file', async (request, reply) => {
    const { file } = request.params;
    const result = parseScenario(request.body);
    if (!result.ok) return reply.code(400).send(result);
    await replaceScenario(scenariosDir, file, result.scenario);
    return { file };
  });
  app.get<{ Params: { id: string } }>('/api/runs/:id/timeseries.csv', async (request, reply) => {
    const { id } = request.params;
    const csv = controller.csvOf(id);
    if (csv === null) return reply.code(404).send('This run is no longer loaded. See data/runs.');
    return reply
      .type('text/csv; charset=utf-8')
      .header(
        'content-disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(`${id}.csv`)}`,
      )
      .send(csv);
  });
  return app;
}
