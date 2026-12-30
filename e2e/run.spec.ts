import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import WebSocket from 'ws';
import { expect, test } from './setup';

// All tests here share the one run that the server can hold.
test.describe.configure({ mode: 'serial' });

const HEADER =
  'system_timestamp,sim_second,active_intervention,total_tracks,visible_tracks,total_zones,' +
  'cumulative_clicks,cumulative_safety_alerts';

const status = (page: Page) => page.getByRole('status');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function openWindows(page: Page, scenario: string, participantCode = '') {
  const participant = await page.context().newPage();
  await participant.goto('/participant?style=blank');
  await page.goto('/researcher');
  await page.getByLabel('Scenario').selectOption(scenario);
  await page.getByLabel('Participant code').fill(participantCode);
  await press(page, 'Load scenario');
  await expect(status(page)).toHaveText('Ready to start');
  await expect(participant.locator('.maplibregl-map')).toBeVisible();
  return participant;
}

async function exportCsv(page: Page): Promise<Download> {
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export CSV' }).click();
  return downloading;
}

const places = (participant: Page) =>
  participant
    .locator('.track')
    .evaluateAll((tracks) => tracks.map((track) => (track as HTMLElement).style.transform));

/** Checks every row and returns the real time between neighboring rows, in milliseconds. */
async function checkCsv(download: Download, lastSecond?: number) {
  const lines = (await readFile(await download.path(), 'utf8')).trimEnd().split('\n');
  expect(lines.shift()).toBe(HEADER);
  if (lastSecond !== undefined) expect(lines).toHaveLength(lastSecond + 1);
  const times = lines.map((line, second) => {
    const [time, ...values] = line.split(',');
    // The scheduled rule of the test scenarios starts at second 1.
    const active = second < 1 ? 'NONE' : 'HIGHLIGHT';
    expect(values).toEqual([String(second), active, '3', '3', '1', '0', '0']);
    expect(time).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    return Date.parse(time!);
  });
  return times.slice(1).map((time, i) => time - times[i]!);
}

test('start, pause, resume, stop: the participant follows and the CSV is exact', async ({
  page,
}) => {
  const participant = await openWindows(page, 'long.json', 'P07');
  await expect(participant.locator('.track')).toHaveCount(0);

  await press(page, 'Start');
  await expect(participant.locator('.track')).toHaveCount(3);
  await expect(participant.locator('.track-label').first()).toHaveText(
    /CIV101\s*450 kt\s*34000 ft/,
  );
  const first = await places(participant);
  await expect.poll(() => places(participant)).not.toEqual(first);
  await page.waitForTimeout(1200);

  await press(page, 'Pause');
  await expect(status(page)).toHaveText('Paused');
  await participant.waitForTimeout(200);
  const frozen = await places(participant);
  await participant.waitForTimeout(1500);
  expect(await places(participant)).toEqual(frozen);

  await press(page, 'Resume');
  await expect.poll(() => places(participant)).not.toEqual(frozen);
  await page.waitForTimeout(1200);
  const downloads: Download[] = [];
  page.on('download', (item) => downloads.push(item));
  await press(page, 'Stop');
  await expect(status(page)).toHaveText('Ended');
  await page.waitForTimeout(500);
  expect(downloads, 'nothing downloads until asked').toEqual([]);
  const download = await exportCsv(page);
  expect(download.suggestedFilename()).toMatch(/_Long-test_P07\.csv$/);
  await expect(participant.locator('.track')).toHaveCount(0);

  const gaps = await checkCsv(download);
  expect(gaps.length).toBeGreaterThanOrEqual(2);
  const pauses = gaps.filter((gap) => Math.abs(gap - 1000) > 2);
  expect(pauses).toHaveLength(1);
  expect(pauses[0]).toBeGreaterThan(2500);

  const folder = `e2e/.data/4499/runs/${download.suggestedFilename().replace('.csv', '')}`;
  expect(await readFile(`${folder}/timeseries.csv`, 'utf8')).toBe(
    await readFile(await download.path(), 'utf8'),
  );
  expect(JSON.parse(await readFile(`${folder}/scenario.json`, 'utf8'))).toEqual(
    JSON.parse(await readFile('e2e/data/scenarios/long.json', 'utf8')),
  );
  const events = (await readFile(`${folder}/events.jsonl`, 'utf8'))
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
  expect(events.map(({ type }) => type)).toEqual([
    'run_started',
    'intervention_started',
    'run_paused',
    'run_resumed',
    'run_ended',
  ]);
  expect(events[0]).toMatchObject({ scenario: 'Long test', participantCode: 'P07' });
  expect(events.at(-1)).toMatchObject({ reason: 'stopped' });
});

test('a run ends by itself and its CSV can be exported, also after a reload', async ({ page }) => {
  const participant = await openWindows(page, 'short.json');
  const downloads: Download[] = [];
  page.on('download', (download) => downloads.push(download));
  await press(page, 'Start');
  await expect(status(page)).toHaveText('Ended', { timeout: 6000 });
  await expect(participant.locator('.track')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(downloads, 'nothing downloads until asked').toEqual([]);

  await page.reload();
  const gaps = await checkCsv(await exportCsv(page), 3);
  for (const gap of gaps) expect(Math.abs(gap - 1000)).toBeLessThanOrEqual(2);
});

test('a participant window opened or reloaded during a run joins at the right time', async ({
  page,
}) => {
  const participant = await openWindows(page, 'long.json');
  await press(page, 'Start');
  await expect(participant.locator('.track')).toHaveCount(3);
  await participant.waitForTimeout(500);
  await participant.reload();
  await expect(participant.locator('.track')).toHaveCount(3);
  await press(page, 'Pause');
  const second = await page.context().newPage();
  await second.goto('/participant?style=blank');
  await expect(second.locator('.track')).toHaveCount(3);
  await expect.poll(async () => await places(second)).toEqual(await places(participant));
  await press(page, 'Stop');
});

test('starting needs a participant window, and broken scenarios are explained', async ({
  page,
}) => {
  await page.goto('/researcher');
  await page.getByLabel('Scenario').selectOption('short.json');
  await press(page, 'Load scenario');
  await expect(status(page)).toHaveText('Ready to start');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
  await page.getByText('broken.json cannot be used').click();
  await expect(page.getByText(/aircraft\[1\]\.route:/)).toBeVisible();
});

/** Messages the server sends in `ms`, after optionally sending it a command. */
const listen = (url: string, options: { origin?: string; command?: object; ms: number }) =>
  new Promise<{ messages: string[]; refused: boolean }>((resolve) => {
    const messages: string[] = [];
    const socket = new WebSocket(url, { origin: options.origin });
    socket.on('open', () => {
      if (options.command) socket.send(JSON.stringify(options.command));
      setTimeout(() => socket.close(), options.ms);
    });
    socket.on('message', (data) => messages.push(String(data)));
    socket.on('error', () => resolve({ messages, refused: true }));
    socket.on('close', () => resolve({ messages, refused: false }));
  });

test('the participant connection carries no secrets and cannot control the run', async ({
  page,
  baseURL,
}) => {
  await page.goto('/researcher');
  await page.getByLabel('Scenario').selectOption('long.json');
  await press(page, 'Load scenario');
  await expect(status(page)).toHaveText('Ready to start');
  const url = `${baseURL!.replace('http', 'ws')}/ws/participant`;
  const { messages } = await listen(url, { command: { type: 'start' }, ms: 400 });
  expect(messages.length).toBeGreaterThan(0);
  expect(messages.join()).not.toMatch(/HIGH_LOAD|DECLUTTER|HIGHLIGHT|Long test|duration/);
  await expect(status(page)).toHaveText('Ready to start');
});

test('pages from other websites are refused', async ({ request, baseURL }) => {
  const origin = 'https://example.com';
  expect((await request.get('/api/scenarios', { headers: { origin } })).status()).toBe(403);
  expect((await request.get('/api/scenarios', { headers: { host: 'evil.test' } })).status()).toBe(
    403,
  );
  const url = `${baseURL!.replace('http', 'ws')}/ws/researcher`;
  expect(await listen(url, { origin, command: { type: 'stop' }, ms: 200 })).toEqual({
    messages: [],
    refused: true,
  });
});
