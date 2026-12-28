import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { savedAreaSchema } from '@c2/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const number = z.coerce.number().int().min(0);
const tileSchema = z.object({ id: savedAreaSchema, z: number.max(14), x: number, y: number });

const areaSchema = z.strictObject({
  maxzoom: z.number().int().min(0).max(14),
  /** West, south, east, north. */
  bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  attribution: z.string(),
  source: z.string(),
  savedAt: z.string(),
});

const AREA_FILE = 'area.json';

/** An area counts as saved once its description exists, which is written after all its tiles. */
export const isAreaSaved = (mapsDir: string, id: string): boolean =>
  existsSync(join(mapsDir, id, AREA_FILE));

/** Stores and serves copies of parts of the Clean map. The browser downloads the tiles. */
export function registerMapAreas(app: FastifyInstance, mapsDir: string): void {
  const tilePath = ({ id, z, x, y }: z.infer<typeof tileSchema>) =>
    join(mapsDir, id, String(z), String(x), `${y}.pbf`);

  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_, body, done) =>
    done(null, body),
  );

  app.put<{ Body: Buffer }>('/api/maps/:id/:z/:x/:y', async (request, reply) => {
    const tile = tileSchema.parse(request.params);
    if (isAreaSaved(mapsDir, tile.id)) return reply.code(409).send('This area is already saved');
    await mkdir(join(tilePath(tile), '..'), { recursive: true });
    await writeFile(tilePath(tile), request.body);
    return reply.code(204).send();
  });

  app.put('/api/maps/:id', async (request, reply) => {
    const id = savedAreaSchema.parse((request.params as { id: string }).id);
    const area = areaSchema.parse(request.body);
    await writeFile(join(mapsDir, id, AREA_FILE), JSON.stringify(area, null, 2), { flag: 'wx' });
    return reply.code(204).send();
  });

  // The map library reads this description and then asks for the tiles.
  app.get('/api/maps/:id', async (request, reply) => {
    const id = savedAreaSchema.parse((request.params as { id: string }).id);
    if (!isAreaSaved(mapsDir, id)) return reply.code(404).send('This map area is not saved here');
    const area = areaSchema.parse(JSON.parse(await readFile(join(mapsDir, id, AREA_FILE), 'utf8')));
    return {
      tilejson: '3.0.0',
      tiles: [`http://${request.headers.host}/api/maps/${encodeURIComponent(id)}/{z}/{x}/{y}`],
      minzoom: 0,
      maxzoom: area.maxzoom,
      bounds: area.bounds,
      attribution: area.attribution,
    };
  });

  app.get('/api/maps/:id/:z/:x/:y', async (request, reply) => {
    try {
      const tile = await readFile(tilePath(tileSchema.parse(request.params)));
      return reply.type('application/x-protobuf').send(tile);
    } catch {
      return reply.code(404).send('Outside the saved area');
    }
  });
}
