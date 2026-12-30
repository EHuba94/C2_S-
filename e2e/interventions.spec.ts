import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Scenario } from '@c2/core';
import type { Page } from '@playwright/test';
import { ADDRESS } from './ports';
import { button, clickAircraft, form, startRun, stopRun, track } from './session';
import { expect, test } from './setup';

test.use({ baseURL: ADDRESS.interventions });
// All tests here share the one run that this server can hold.
test.describe.configure({ mode: 'serial' });

const URL = `${ADDRESS.interventions}/api/signals`;
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';

/** Sends a signal the way a workload model would. */
async function sendWithPython(signal: string) {
  const { stdout } = await promisify(execFile)(PYTHON, [
    'tools/send_signal.py',
    signal,
    '--address',
    URL,
  ]);
  return JSON.parse(stdout);
}

/** The drawn aircraft. The element around it has no size, so it would always count as hidden. */
const symbol = (page: Page, id: string) => track(page, id).locator('svg');

/** The value beside a term in the researcher's status list. */
const status = (page: Page, term: string) =>
  page
    .locator('dt', { hasText: new RegExp(`^${term}$`) })
    .locator('xpath=following-sibling::dd[1]');

test('a signal hides aircraft, closes their forms, and is explained to the researcher only', async ({
  page,
  request,
}) => {
  const received: string[] = [];
  page.context().on('page', (opened) =>
    opened.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        if (opened.url().includes('/participant')) received.push(String(payload));
      }),
    ),
  );
  const { participant } = await startRun(page, request, { name: 'Signals' });
  await expect(status(page, 'Waits for signals')).toHaveText('HIGH_LOAD, NORMAL_LOAD');
  await expect(status(page, 'Last signal')).toHaveText('None received');
  await clickAircraft(participant, 'a1');
  await clickAircraft(participant, 'a2');
  await expect(form(participant, 'CIV101')).toBeVisible();

  expect(await sendWithPython('HIGH_LOAD')).toMatchObject({
    run: 'running',
    started: ['DECLUTTER'],
  });
  await expect(symbol(participant, 'a1')).toBeHidden();
  await expect(form(participant, 'CIV101')).toHaveCount(0);
  await expect(form(participant, 'HELO7')).toBeVisible();
  await expect(symbol(participant, 'a2')).toBeVisible();
  await expect(status(page, 'Interventions')).toContainText('DECLUTTER');
  await expect(status(page, 'Last signal')).toContainText(
    /^HIGH_LOAD from send_signal.py at .*: started DECLUTTER$/,
  );

  // An edit brings another aircraft under the active rule.
  await form(participant, 'HELO7')
    .getByLabel(/^Altitude/)
    .fill('30000');
  await button(participant, 'Save').click();
  await expect(symbol(participant, 'a2')).toBeHidden();
  await expect(form(participant, 'HELO7')).toHaveCount(0);

  await sendWithPython('HIGH_LAOD');
  await expect(status(page, 'Last signal')).toContainText('not used by this scenario');
  await participant.waitForTimeout(1100);
  await sendWithPython('NORMAL_LOAD');
  await expect(symbol(participant, 'a1')).toBeVisible();
  await expect(symbol(participant, 'a2')).toBeVisible();
  await expect(form(participant, 'CIV101')).toHaveCount(0);

  const { rows, ofType } = await stopRun(page);
  expect(ofType('signal_received').map(({ signal }) => signal)).toEqual([
    'HIGH_LOAD',
    'HIGH_LAOD',
    'NORMAL_LOAD',
  ]);
  // Only the fighter is left while both others are hidden.
  expect(
    rows.some(([, , names, total, visible]) => {
      return names!.includes('DECLUTTER') && total === '3' && visible === '1';
    }),
  ).toBe(true);
  expect(received.length).toBeGreaterThan(3);
  expect(received.join()).not.toMatch(/DECLUTTER|HIGHLIGHT|_LOAD|LAOD/);
});

test('a scheduled rule changes the color and reverts by itself', async ({ page, request }) => {
  const { participant } = await startRun(page, request, {
    name: 'Scheduled',
    rules: [
      {
        name: 'HIGHLIGHT',
        match: [{ field: 'type', isOneOf: ['Fighter Jet'] }],
        trigger: { on: 'time', atSecond: 1 },
        revert: { on: 'duration', seconds: 2 },
        effect: { kind: 'color', color: '#ff00aa' },
      },
    ],
  });
  const color = (id: string) =>
    track(participant, id).evaluate((element) => getComputedStyle(element).color);
  await expect.poll(() => color('a3')).toBe('rgb(255, 0, 170)');
  expect(await color('a2')).not.toBe('rgb(255, 0, 170)');
  await expect(status(page, 'Interventions')).toHaveText('HIGHLIGHT');
  await expect.poll(() => color('a3')).toBe(await color('a2'));
  await expect(status(page, 'Interventions')).toHaveText('None active');
  await stopRun(page);
});

test('a signal reaches the participant screen in under 200 ms', async ({ page, request }) => {
  const { participant } = await startRun(page, request, { name: 'Speed of signals' });
  const model = new WebSocket(`${ADDRESS.interventions.replace('http', 'ws')}/ws/signals`);
  await new Promise((resolve) => model.addEventListener('open', resolve, { once: true }));
  const viaSocket = (signal: string) => Promise.resolve(model.send(JSON.stringify({ signal })));
  const viaHttp = (signal: string) => request.post(URL, { data: { signal } });

  const delays: number[] = [];
  for (let i = 0; i < 20; i++) {
    const hide = i % 2 === 0;
    // Resolves in the frame after the one that drew the change, when it is on the screen.
    const shown = await participant.evaluateHandle((hidden) => {
      const root = document.querySelector<HTMLElement>('[data-track-id="a1"]')!;
      return {
        time: new Promise<number>((resolve) => {
          const look = () =>
            (root.style.display === 'none') === hidden
              ? requestAnimationFrame(() => resolve(Date.now()))
              : requestAnimationFrame(look);
          look();
        }),
      };
    }, hide);
    const sent = Date.now();
    await (i % 4 < 2 ? viaHttp : viaSocket)(hide ? 'HIGH_LOAD' : 'NORMAL_LOAD');
    delays.push((await shown.evaluate(({ time }) => time)) - sent);
  }
  model.close();
  console.log(`Signal to screen, ms: ${delays.join(' ')}`);
  expect(Math.max(...delays)).toBeLessThan(200);
  await stopRun(page);
});

test('build, order and save intervention rules in the editor', async ({ page, request }) => {
  const { scenario } = await (await request.get('/api/scenarios/long.json')).json();
  const response = await request.post('/api/scenarios', {
    data: { ...scenario, name: 'Rules', rules: [] },
  });
  const { file } = await response.json();
  await page.goto(`/editor?style=blank&file=${file}`);
  await expect(page.locator('.track')).toHaveCount(3);
  const plain = await track(page, 'a1').evaluate((element) => getComputedStyle(element).color);
  const color = (id: string) =>
    track(page, id).evaluate((element) => getComputedStyle(element).color);
  await button(page, 'Interventions').click();

  await button(page, 'Add intervention').click();
  await expect(page.getByLabel('Affected aircraft')).toContainText('Applies to 3 of 3');
  await page.getByLabel(/^Intervention name/).fill('warn fast');
  await button(page, 'Add condition').click();
  await page.getByRole('combobox', { name: 'Field', exact: true }).selectOption('speed');
  await page.getByLabel('From (kt)').fill('400');
  await page.getByLabel('To (kt)').fill('500');
  await expect(page.getByLabel('Affected aircraft')).toContainText('1 of 3 aircraft');
  await expect(page.getByLabel('Affected aircraft')).toContainText('CIV101');
  // The map shows which aircraft it applies to.
  await expect.poll(() => color('a1')).toBe('rgb(255, 176, 0)');
  expect(await color('a2')).toBe(plain);
  await page.getByLabel('Start time (seconds)').fill('20');
  await page.getByLabel('Lasts (seconds)').fill('15');

  await button(page, 'Add intervention').click();
  await page.getByLabel(/^Intervention name/).fill('WARN_FAST');
  await page.getByRole('combobox', { name: 'Effect', exact: true }).selectOption('hide');
  await page.getByRole('combobox', { name: 'Starts', exact: true }).selectOption('signal');
  await page.getByRole('combobox', { name: 'Ends', exact: true }).selectOption('signal');
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toContainText('Two rules have the same name');
  await page.getByLabel(/^Intervention name/).fill('CLEAR');
  await button(page, 'Move up').click();
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toHaveText(/^Saved as /);

  const saved: Scenario = (await (await request.get(`/api/scenarios/${file}`)).json()).scenario;
  expect(saved.rules).toEqual([
    {
      name: 'CLEAR',
      match: [],
      trigger: { on: 'signal', signal: 'HIGH_LOAD' },
      revert: { on: 'signal', signal: 'NORMAL_LOAD' },
      effect: { kind: 'hide' },
    },
    {
      name: 'WARN_FAST',
      match: [{ field: 'speed', min: 400, max: 500 }],
      trigger: { on: 'time', atSecond: 20 },
      revert: { on: 'duration', seconds: 15 },
      effect: { kind: 'color', color: '#ffb000' },
    },
  ]);
});
