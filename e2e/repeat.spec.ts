import type { APIRequestContext, Page } from '@playwright/test';
import { ADDRESS } from './ports';
import { button, clickAircraft, form, readRun, startRun, track } from './session';
import { expect, test } from './setup';

test.use({ baseURL: ADDRESS.repeat });

/** One session with the same actions and signals at the same moments of the run. */
async function session(page: Page, request: APIRequestContext) {
  const { participant } = await startRun(page, request, { name: 'Repeat', durationSeconds: 9 });
  const started = Date.now();
  // Between two rows, so that small delays do not move an action to another row.
  const during = (second: number) =>
    participant.waitForTimeout(Math.max(0, started + second * 1000 + 300 - Date.now()));
  const signal = (name: string) => request.post('/api/signals', { data: { signal: name } });

  await during(1);
  await participant.mouse.click(600, 600);
  await button(participant, 'Safety alert').click();
  await during(2);
  await signal('HIGH_LOAD');
  await during(3);
  await clickAircraft(participant, 'a2');
  await during(4);
  await form(participant, 'HELO7')
    .getByLabel(/^Altitude/)
    .fill('31000');
  await button(participant, 'Save').click();
  await expect(track(participant, 'a2').locator('svg')).toBeHidden();
  await during(5);
  await button(participant, 'Add circle zone').click();
  await participant.mouse.move(500, 600);
  await participant.mouse.down();
  await participant.mouse.move(540, 640, { steps: 4 });
  await participant.mouse.up();
  await during(6);
  await signal('NORMAL_LOAD');
  await expect(page.getByRole('link', { name: 'Export CSV' })).toBeVisible();
  const { rows, events } = await readRun(page);
  await participant.close();
  return { rows, events };
}

test('two sessions with the same input give the same data', async ({ page, request }) => {
  const first = await session(page, request);
  const second = await session(page, request);

  const withoutTime = (rows: string[][]) => rows.map(([, ...cells]) => cells.join());
  expect(withoutTime(second.rows)).toEqual(withoutTime(first.rows));
  expect(first.rows).toHaveLength(10);
  // The table is only worth comparing if the actions reached it.
  expect(first.rows.map((cells) => cells.slice(2).join())).toEqual([
    'NONE,3,3,1,0,0',
    'HIGHLIGHT,3,3,1,0,0',
    'HIGHLIGHT,3,3,1,2,1',
    'DECLUTTER|HIGHLIGHT,3,2,1,2,1',
    'DECLUTTER|HIGHLIGHT,3,2,1,3,1',
    'DECLUTTER|HIGHLIGHT,3,1,1,4,1',
    'DECLUTTER|HIGHLIGHT,3,1,2,6,1',
    'HIGHLIGHT,3,3,2,6,1',
    'HIGHLIGHT,3,3,2,6,1',
    'HIGHLIGHT,3,3,2,6,1',
  ]);
  const types = (events: { type: string }[]) => events.map(({ type }) => type);
  expect(types(second.events)).toEqual(types(first.events));
});
