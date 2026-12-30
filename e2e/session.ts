import { readFile } from 'node:fs/promises';
import { parseScenario } from '@c2/core';
import type { APIRequestContext, Page } from '@playwright/test';
import { expect } from './setup';

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const form = (page: Page, name: string) => page.getByRole('form', { name, exact: true });
export const mapArea = (page: Page) => page.locator('.map-area');
export const track = (page: Page, id: string) => page.locator(`[data-track-id="${id}"]`);
export const command = (page: Page, name: string) => button(page, name).click();

/** Loads a variant of the long test scenario and starts it. */
export async function startRun(page: Page, request: APIRequestContext, change: object = {}) {
  const { scenario } = await (await request.get('/api/scenarios/long.json')).json();
  const response = await request.post('/api/scenarios', { data: { ...scenario, ...change } });
  const { file } = await response.json();
  const participant = await page.context().newPage();
  await participant.goto('/participant?style=blank');
  await page.goto('/researcher');
  await page.getByLabel('Scenario').selectOption(file);
  await command(page, 'Load scenario');
  await expect(participant.locator('.maplibregl-canvas')).toBeVisible();
  await command(page, 'Start');
  await expect(participant.locator('.track')).toHaveCount(3);
  const parsed = parseScenario({ ...scenario, ...change });
  if (!parsed.ok) throw new Error(parsed.problems.join());
  return { participant, scenario: parsed.scenario };
}

/** Stops the run and reads the files it left. */
export async function stopRun(page: Page) {
  await command(page, 'Stop');
  return readRun(page);
}

/** Reads the files of the run that the researcher window shows. */
export async function readRun(page: Page) {
  const { port } = new URL(page.url());
  const folder = (await page.locator('code').textContent())!;
  const read = (file: string) =>
    readFile(`e2e/.${folder.replace('/', `/${port}/`)}/${file}`, 'utf8');
  const events = (await read('events.jsonl'))
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
  const rows = (await read('timeseries.csv'))
    .trimEnd()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','));
  const last = rows.at(-1)!;
  return {
    events,
    rows,
    ofType: (type: string) => events.filter((event) => event.type === type),
    last: { tracks: last[3], zones: last[5], clicks: Number(last[6]), alerts: Number(last[7]) },
  };
}

/** Aircraft never stand still, so the usual wait for a steady target would not end. */
export async function clickAircraft(page: Page, id: string) {
  const box = (await track(page, id).locator('svg').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
