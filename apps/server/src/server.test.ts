import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import demo from '../../../data/scenarios/demo.json';
import { createServer } from './server';

const headers = { host: '127.0.0.1:4400' };
let dir: string;
let app: FastifyInstance;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'c2-'));
  await cp('data/scenarios', join(dir, 'scenarios'), { recursive: true });
  app = createServer({ dataDir: dir });
});
afterEach(async () => {
  await app.close();
  await rm(dir, { recursive: true });
});

const scenarioFiles = () => readdir(join(dir, 'scenarios'));

describe('scenario files', () => {
  const save = (payload: object) =>
    app.inject({ method: 'POST', url: '/api/scenarios', headers, payload });

  it('gives a new scenario a free name and never overwrites another one', async () => {
    const files = [];
    for (const name of ['Demo', 'Demo', 'Pilot / 1: day', '???']) {
      files.push((await save({ ...demo, name })).json().file);
    }
    expect(files).toEqual(['demo-2.json', 'demo-3.json', 'pilot-1-day.json', 'scenario.json']);
    expect(JSON.parse(await readFile(join(dir, 'scenarios/demo.json'), 'utf8'))).toEqual(demo);
  });

  it('gives back exactly what was saved', async () => {
    const changed = { ...demo, durationSeconds: 77 };
    const url = '/api/scenarios/demo.json';
    await app.inject({ method: 'PUT', url, headers, payload: { ...changed, rules: [] } });
    const loaded = await app.inject({ url, headers });
    expect(loaded.json()).toEqual({ ok: true, scenario: { ...changed, rules: [] } });
    expect(await scenarioFiles()).toEqual(['demo.json']);
  });

  it('refuses invalid scenarios and explains why', async () => {
    const response = await save({ ...demo, durationSeconds: -1 });
    expect(response.statusCode).toBe(400);
    expect(response.json().problems[0]).toMatch(/^durationSeconds:/);
    expect(await scenarioFiles()).toEqual(['demo.json']);
  });

  it.each(['..%2Fescape.json', '..%5Cescape.json', 'demo.txt'])(
    'refuses the file name %s',
    async (file) => {
      const url = `/api/scenarios/${file}`;
      expect((await app.inject({ url, headers })).json().ok).toBe(false);
      const response = await app.inject({ method: 'PUT', url, headers, payload: demo });
      expect(response.statusCode).toBe(500);
      expect(await readdir(dir)).toEqual(['scenarios']);
    },
  );
});

describe('saved map areas', () => {
  const area = {
    maxzoom: 3,
    bounds: [1, 2, 3, 4],
    attribution: 'credit',
    source: 'x',
    savedAt: 'now',
  };
  const putTile = (path: string) =>
    app.inject({
      method: 'PUT',
      url: `/api/maps/${path}`,
      headers: { ...headers, 'content-type': 'application/octet-stream' },
      payload: Buffer.from([1, 2, 3]),
    });

  it('serves an area only once it is complete, and then keeps it unchanged', async () => {
    expect((await putTile('test-1/3/4/2')).statusCode).toBe(204);
    expect((await app.inject({ url: '/api/maps/test-1', headers })).statusCode).toBe(404);
    await app.inject({ method: 'PUT', url: '/api/maps/test-1', headers, payload: area });
    expect((await app.inject({ url: '/api/maps/test-1', headers })).json()).toMatchObject({
      tiles: ['http://127.0.0.1:4400/api/maps/test-1/{z}/{x}/{y}'],
      maxzoom: 3,
      bounds: [1, 2, 3, 4],
      attribution: 'credit',
    });
    const tile = await app.inject({ url: '/api/maps/test-1/3/4/2', headers });
    expect([...tile.rawPayload]).toEqual([1, 2, 3]);
    expect((await app.inject({ url: '/api/maps/test-1/3/0/0', headers })).statusCode).toBe(404);
    expect((await putTile('test-1/3/4/2')).statusCode).toBe(409);
  });

  it.each(['..%2Fx/1/1/1', 'a/1/..%2F..%2Fx/1', 'a/99/1/1'])('refuses %s', async (path) => {
    expect((await putTile(path)).statusCode).toBe(400);
    expect(await readdir(dir)).toEqual(['scenarios']);
  });
});

describe('signals', () => {
  const send = (payload: unknown, extra: object = {}) =>
    app.inject({
      method: 'POST',
      url: '/api/signals',
      headers,
      payload: payload as object,
      ...extra,
    });

  it('answers what the signal did, and explains what is wrong with one', async () => {
    expect((await send({ signal: 'HIGH_LOAD', source: 'test' })).json()).toMatchObject({
      signal: 'HIGH_LOAD',
      run: 'none',
      started: [],
    });
    const wrong = await send({ level: 'HIGH_LOAD' });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().problems[0]).toContain('signal');
  });

  it('accepts other computers only as an option, and only for signals', async () => {
    const other = { remoteAddress: '192.168.1.20', headers: { host: '192.168.1.5:4400' } };
    const signal = { signal: 'HIGH_LOAD' };
    expect((await send(signal, other)).statusCode).toBe(403);
    await app.close();
    app = createServer({ dataDir: dir, networkSignals: true });
    expect((await send(signal, other)).statusCode).toBe(200);
    const list = { method: 'GET', url: '/api/scenarios' } as const;
    expect((await app.inject({ ...list, ...other })).statusCode).toBe(403);
    const pretending = { ...other, headers };
    expect((await app.inject({ ...list, ...pretending })).statusCode).toBe(403);
    const website = { ...other, headers: { ...other.headers, origin: 'https://example.com' } };
    expect((await send(signal, website)).statusCode).toBe(403);
  });
});
