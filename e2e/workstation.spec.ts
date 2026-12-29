import { readFile } from 'node:fs/promises';
import {
  createFlight,
  parseScenario,
  positionAt,
  type LonLat,
  type Scenario,
  type Zone,
} from '@c2/core';
import type { APIRequestContext, Page } from '@playwright/test';
import { ADDRESS, PORTS } from './ports';
import { expect, test } from './setup';

test.use({ baseURL: ADDRESS.workstation });
// All tests here share the one run that this server can hold.
test.describe.configure({ mode: 'serial' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const form = (page: Page, name: string) => page.getByRole('form', { name, exact: true });
const mapArea = (page: Page) => page.locator('.map-area');
const track = (page: Page, id: string) => page.locator(`[data-track-id="${id}"]`);
const command = (page: Page, name: string) => button(page, name).click();

/** Loads a variant of the long test scenario and starts it. */
async function startRun(page: Page, request: APIRequestContext, change: object = {}) {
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
async function stopRun(page: Page) {
  await command(page, 'Stop');
  const folder = (await page.locator('code').textContent())!;
  const read = (file: string) =>
    readFile(`e2e/.${folder.replace('/', `/${PORTS.workstation}/`)}/${file}`, 'utf8');
  const events = (await read('events.jsonl'))
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
  const last = (await read('timeseries.csv')).trimEnd().split('\n').at(-1)!.split(',');
  return {
    events,
    ofType: (type: string) => events.filter((event) => event.type === type),
    last: { tracks: last[3], zones: last[5], clicks: Number(last[6]), alerts: Number(last[7]) },
  };
}

/** Where a place is on the page, computed apart from the map library. */
async function toPage(page: Page, { map }: Scenario, point: LonLat) {
  const world = 512 * 2 ** map.zoom;
  const x = ({ lon }: LonLat) => (lon / 360) * world;
  const y = ({ lat }: LonLat) =>
    (-Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * world;
  const box = (await mapArea(page).boundingBox())!;
  return {
    x: box.x + box.width / 2 + x(point) - x(map.center),
    y: box.y + box.height / 2 + y(point) - y(map.center),
  };
}

/** Aircraft never stand still, so the usual wait for a steady target would not end. */
async function clickAircraft(page: Page, id: string) {
  const box = (await track(page, id).locator('svg').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

test('an edited speed changes the form and the label, but not the flight', async ({
  page,
  request,
}) => {
  const { participant, scenario } = await startRun(page, request, { name: 'Edit' });
  await clickAircraft(participant, 'a2');
  const helo = form(participant, 'HELO7');
  await expect(helo.getByLabel('Speed')).toHaveValue('140');
  // Callsign, type, destination and ETA are not editable in this scenario.
  await expect(helo.getByRole('textbox')).toHaveCount(3);
  await expect(helo.getByText('Pescara')).toBeVisible();
  await expect(button(participant, 'Save')).toBeDisabled();

  await helo.getByLabel('Speed').fill('fast');
  await helo.getByLabel('Speed').press('Enter');
  await expect(helo.getByRole('alert')).toHaveText('Enter a number above 0, up to 3000');
  await expect(track(participant, 'a2')).toContainText('140 kt');
  await helo.getByLabel('Speed').fill('2900');
  await helo.getByLabel('Target altitude').fill('');
  await button(participant, 'Save').click();
  await expect(track(participant, 'a2')).toContainText('2900 kt');
  await expect(helo.getByLabel('Speed')).toHaveValue('2900');
  await expect(helo.getByRole('alert')).toHaveCount(0);

  await participant.waitForTimeout(1500);
  await command(page, 'Pause');
  await expect(page.getByRole('status')).toHaveText('Paused');
  await participant.waitForTimeout(300);
  const box = (await track(participant, 'a2').locator('svg').boundingBox())!;
  const shown = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  // A window opened later shows the edited value at the same place.
  await participant.reload();
  await expect(track(participant, 'a2')).toContainText('2900 kt');
  const again = (await track(participant, 'a2').locator('svg').boundingBox())!;
  expect(Math.abs(again.x + again.width / 2 - shown.x)).toBeLessThan(0.6);

  const { ofType } = await stopRun(page);
  const seconds = ofType('run_paused')[0].sim_seconds;
  const helicopter = scenario.aircraft[1]!;
  const at = (speed: number) =>
    toPage(
      participant,
      scenario,
      positionAt(
        createFlight({ ...helicopter, fields: { ...helicopter.fields, speed } }, 20),
        seconds,
      ),
    );
  const distance = (a: typeof shown, b: typeof shown) => Math.hypot(a.x - b.x, a.y - b.y);
  expect(distance(shown, await at(140))).toBeLessThan(1);
  expect(distance(await at(2900), await at(140)), 'the test can tell them apart').toBeGreaterThan(
    4,
  );
  expect(ofType('field_edited')).toMatchObject([
    { callsign: 'HELO7', field: 'speed', from: 140, to: 2900 },
    { callsign: 'HELO7', field: 'targetAltitude', from: 2500, to: null },
  ]);
});

test('every click counts once, wherever it is, and only while the run is going', async ({
  page,
  request,
}) => {
  const { participant } = await startRun(page, request, { name: 'Clicks' });
  const targets: string[] = [];
  const at = async (target: string, x: number, y: number) => {
    targets.push(target);
    await participant.mouse.click(x, y);
  };
  const on = async (target: string, name: string) => {
    targets.push(target);
    await button(participant, name).click();
  };
  await at('up_bar', 600, 20);
  await at('down_bar', 600, 785);
  await on('side_panel_toggle', 'Collapse panel');
  await on('add_circle_zone', 'Add circle zone');
  await on('drawing_cancel', 'Cancel');
  await on('side_panel_toggle', 'Expand panel');
  await at('map', 700, 700);
  // A drag is one click. It pans the map here.
  targets.push('map');
  await drag(participant, [700, 700], [720, 710]);
  targets.push('aircraft');
  await clickAircraft(participant, 'a2');
  const helo = form(participant, 'HELO7');
  targets.push('aircraft_form_title');
  await helo.getByRole('heading').click();
  targets.push('aircraft_form_speed');
  await helo.getByLabel('Speed').click();
  targets.push('aircraft_form_close');
  await helo.getByRole('button', { name: 'Close' }).click();
  await on('safety_alert', 'Safety alert');
  targets.push('safety_alert', 'safety_alert');
  await button(participant, 'Safety alert').dblclick();
  // Keys are not clicks, and must not repeat the alert.
  await participant.keyboard.press('Enter');
  await participant.keyboard.press('Space');
  targets.push('map');
  await participant.mouse.click(700, 700, { button: 'right' });
  // The map credit stays readable, but its links must not leave the page.
  await expect(participant.locator('.maplibregl-ctrl-attrib')).toBeAttached();

  await command(page, 'Pause');
  await expect(participant.locator('.workstation')).toHaveAttribute('inert');
  await participant.mouse.click(700, 700);
  await participant.mouse.click(1130, 80);
  await command(page, 'Resume');
  await expect(participant.locator('.workstation')).not.toHaveAttribute('inert');
  await on('safety_alert', 'Safety alert');
  await page.waitForTimeout(1100);

  const { ofType, last } = await stopRun(page);
  expect(ofType('click').map(({ target }) => target)).toEqual(targets);
  expect(last).toMatchObject({ clicks: targets.length, alerts: 4 });
  expect(ofType('safety_alert')).toHaveLength(4);
  expect(ofType('click')[8]).toMatchObject({ aircraftId: 'a2', callsign: 'HELO7' });
  expect(ofType('click')[10]).toMatchObject({ aircraftId: 'a2', button: 'left' });
});

test('forms cascade, can be dragged and closed, and never cover the alert button', async ({
  page,
  request,
}) => {
  const { participant } = await startRun(page, request, {
    name: 'Forms',
    editableFields: [
      'callsign',
      'type',
      'speed',
      'altitude',
      'targetAltitude',
      'destination',
      'eta',
    ],
  });
  await clickAircraft(participant, 'a2');
  await clickAircraft(participant, 'a3');
  const helo = form(participant, 'HELO7');
  const viper = form(participant, 'VIPER1');
  const area = (await mapArea(participant).boundingBox())!;
  const [first, second] = [(await helo.boundingBox())!, (await viper.boundingBox())!];
  expect(first.x - area.x).toBeLessThan(20);
  expect(first.y - area.y).toBeLessThan(20);
  expect(second.x - first.x).toBeCloseTo(second.y - first.y, 1);
  expect(second.x).toBeGreaterThan(first.x + 20);

  // Clicking an aircraft again raises its form instead of opening another.
  await clickAircraft(participant, 'a2');
  await expect(participant.getByRole('form')).toHaveCount(2);
  const onTop = await participant.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.closest('form')?.getAttribute('aria-label'),
    [second.x + 60, second.y + 60],
  );
  expect(onTop).toBe('HELO7');

  // Dragged far beyond the top right corner, the form stays inside and under the button.
  await drag(participant, [first.x + 100, first.y + 15], [1900, -300]);
  const moved = (await helo.boundingBox())!;
  expect(moved.x + moved.width).toBeCloseTo(area.x + area.width, 0);
  expect(moved.y).toBeCloseTo(area.y, 0);
  await button(participant, 'Safety alert').click();

  await helo.getByRole('button', { name: 'Fighter Jet' }).click();
  await helo.getByLabel('Callsign').fill('HELO8');
  await helo.getByLabel('Callsign').press('Enter');
  await expect(form(participant, 'HELO8')).toBeVisible();
  await expect(track(participant, 'a2')).toContainText('HELO8');
  const icon = (id: string) => track(participant, id).locator('path').getAttribute('d');
  expect(await icon('a2')).toBe(await icon('a3'));

  await viper.getByRole('button', { name: 'Close' }).click();
  await expect(participant.getByRole('form')).toHaveCount(1);

  const { ofType } = await stopRun(page);
  expect(ofType('safety_alert')).toHaveLength(1);
  await expect(participant.getByRole('form')).toHaveCount(0);
  await expect(participant.locator('.track')).toHaveCount(0);
});

test('zones can be added, changed and deleted, but not in the saved scenario', async ({
  page,
  request,
}) => {
  const { participant, scenario } = await startRun(page, request, { name: 'Zones' });
  await button(participant, 'Add rectangle zone').click();
  await drag(participant, [650, 560], [780, 660]);
  const added = form(participant, 'Zone 2');
  await expect(added.getByLabel('Name')).toBeFocused();
  await participant.keyboard.type('Fuel');
  await added.getByRole('button', { name: 'Green' }).click();
  await added.getByRole('button', { name: 'Save' }).click();
  const fuel = form(participant, 'Fuel');
  await expect(fuel).toBeVisible();
  await drag(participant, [715, 610], [745, 610]);
  await fuel.getByRole('button', { name: 'Close' }).click();

  // The researcher's own zone can be changed too. Click beside the aircraft that crosses it.
  const place = await toPage(participant, scenario, { lon: 15.8, lat: 42.4 });
  await participant.mouse.click(place.x, place.y);
  const training = form(participant, 'Training area');
  await training.getByRole('button', { name: 'Delete zone' }).click();
  await expect(training).toHaveCount(0);

  await participant.reload();
  await expect(participant.locator('.track')).toHaveCount(3);
  await participant.waitForTimeout(300);
  await participant.mouse.click(place.x, place.y);
  await expect(participant.getByRole('form')).toHaveCount(0);
  await participant.mouse.click(745, 610);
  await expect(fuel).toBeVisible();
  await page.waitForTimeout(1000);

  const { events, ofType, last } = await stopRun(page);
  expect(last.zones).toBe('1');
  expect(events.map(({ type }) => type).filter((type) => type.startsWith('zone'))).toEqual([
    'zone_added',
    'zone_edited',
    'zone_edited',
    'zone_deleted',
  ]);
  const [recolored, moved] = ofType('zone_edited') as { from: Zone; to: Zone }[];
  expect(recolored!.to).toMatchObject({ name: 'Fuel', color: '#4cd07d' });
  expect(recolored!.to.shape).toEqual(recolored!.from.shape);
  expect(moved!.to.shape).not.toEqual(moved!.from.shape);
  const file = await (await request.get('/api/scenarios/zones.json')).json();
  expect(file.scenario.zones).toEqual(scenario.zones);
});

test('a locked map stays locked, also after drawing', async ({ page, request }) => {
  const { scenario: base } = await (await request.get('/api/scenarios/long.json')).json();
  const { participant, scenario } = await startRun(page, request, {
    name: 'Locked',
    map: { ...base.map, participantCanMove: false },
  });
  await button(participant, 'Add circle zone').click();
  await drag(participant, [700, 600], [750, 600]);
  await form(participant, 'Zone 2').getByRole('button', { name: 'Close' }).click();
  await button(participant, 'Add circle zone').click();
  await participant.mouse.move(500, 600);
  await participant.mouse.down();
  await participant.mouse.move(540, 600, { steps: 4 });
  await participant.keyboard.press('Escape');
  await participant.mouse.up();

  await participant.mouse.dblclick(900, 700);
  await drag(participant, [900, 700], [800, 500]);
  await participant.mouse.wheel(0, -500);
  await participant.waitForTimeout(500);
  // Moving or zooming would shift the aircraft far more than its own flight does.
  const start = await toPage(participant, scenario, scenario.aircraft[1]!.route[0]!);
  const box = (await track(participant, 'a2').locator('svg').boundingBox())!;
  expect(Math.hypot(box.x + 12 - start.x, box.y + 12 - start.y)).toBeLessThan(50);
  await stopRun(page);
});

test('the clocks show local and UTC time, and nothing about the run', async ({ page, request }) => {
  const { participant } = await startRun(page, request, { name: 'Secret design' });
  const clocks = participant.locator('.clocks dd');
  await expect(clocks).toHaveCount(2);
  const [local, utc] = await clocks.allTextContents();
  const seconds = (text: string) =>
    text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  const now = new Date();
  const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 86_400 - Math.abs(a - b));
  expect(apart(seconds(utc!), seconds(now.toISOString().slice(11, 19)))).toBeLessThanOrEqual(2);
  expect(apart(seconds(local!), seconds(now.toTimeString().slice(0, 8)))).toBeLessThanOrEqual(2);
  await expect(participant.locator('body')).not.toContainText(/Secret|running|paused/i);
  await stopRun(page);
});
