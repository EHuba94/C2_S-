import type { Scenario } from '@c2/core';
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './setup';

type Point = [x: number, y: number];

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const items = (page: Page, list: string) =>
  page.getByRole('list', { name: list, exact: true }).getByRole('listitem');

async function openEditor(page: Page, file?: string) {
  await page.goto(`/editor?style=blank${file ? `&file=${file}` : ''}`);
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.locator('.track-overlay')).toBeAttached();
}

async function drag(page: Page, from: Point, to: Point) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 12 });
  await page.mouse.up();
}

/** Saves and returns what the server then has on disk. */
async function save(page: Page, request: APIRequestContext): Promise<Scenario> {
  await press(page, 'Save');
  await expect(page.getByRole('alert')).toHaveText(/^Saved as /);
  await expect(page.getByText('All changes saved')).toBeVisible();
  const file = new URL(page.url()).searchParams.get('file')!;
  const result = await (await request.get(`/api/scenarios/${file}`)).json();
  expect(result.ok).toBe(true);
  return result.scenario;
}

/** Creates a copy, so that tests do not change each other's files. */
async function openCopy(page: Page, request: APIRequestContext, name: string) {
  const { scenario } = await (await request.get('/api/scenarios/long.json')).json();
  const response = await request.post('/api/scenarios', { data: { ...scenario, name } });
  await openEditor(page, (await response.json()).file);
  return scenario as Scenario;
}

test('build a 30-aircraft scenario without touching a file', async ({ page, request }) => {
  await openEditor(page);
  await press(page, 'Add aircraft');
  for (const point of [
    [150, 150],
    [300, 200],
    [420, 130],
  ] as Point[]) {
    await page.mouse.click(...point);
  }
  await expect(items(page, 'Waypoints')).toHaveCount(3);
  await press(page, 'Finish route');
  await page.getByLabel('Callsign', { exact: true }).fill('CIV100');
  await page.getByLabel('Speed (kt)').fill('420');
  for (let i = 0; i < 29; i++) await press(page, 'Duplicate');
  await expect(items(page, 'Aircraft')).toHaveCount(30);
  await expect(page.locator('.track')).toHaveCount(30);

  await press(page, 'Settings');
  await page.getByLabel('Scenario name').fill('Thirty aircraft');
  await page.getByLabel('Duration (seconds)').fill('120');
  await page.getByLabel('Map style').selectOption('standard');
  await page.getByLabel('Participant can pan and zoom').uncheck();
  await page.getByRole('group', { name: 'Shown in the aircraft label' }).getByLabel('ETA').check();
  await expect(page.locator('.track')).toHaveCount(30);

  const saved = await save(page, request);
  expect(saved).toMatchObject({
    name: 'Thirty aircraft',
    durationSeconds: 120,
    map: { style: 'standard', participantCanMove: false },
    labelFields: ['callsign', 'speed', 'altitude', 'eta'],
  });
  expect(saved.aircraft).toHaveLength(30);
  expect(new Set(saved.aircraft.map(({ fields }) => fields.callsign)).size).toBe(30);
  expect(saved.aircraft.every(({ fields }) => fields.speed === 420)).toBe(true);

  await page.reload();
  await expect(items(page, 'Aircraft')).toHaveCount(30);
  await expect(page.getByText('All changes saved')).toBeVisible();
});

test('move waypoints and routes with the mouse', async ({ page, request }) => {
  const original = await openCopy(page, request, 'Routes');
  await page.locator('[data-track-id="a2"] svg').click();
  const markers = page.locator('.waypoint');
  await expect(markers).toHaveCount(2);
  await expect(items(page, 'Aircraft').first()).toBeInViewport();

  const center = async (index: number): Promise<Point> => {
    const box = (await markers.nth(index).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const last = await center(1);
  await drag(page, last, [last[0] - 60, last[1] + 90]);
  const moved = await save(page, request);
  const route = (scenario: Scenario) => scenario.aircraft[1]!.route;
  expect(route(moved)[0]).toEqual(route(original)[0]);
  expect(route(moved)[1]!.lon).toBeLessThan(route(original)[1]!.lon);
  expect(route(moved)[1]!.lat).toBeLessThan(route(original)[1]!.lat);

  const [from, to] = [await center(0), await center(1)];
  const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  await drag(page, middle, [middle[0] + 80, middle[1]]);
  const shifted = await save(page, request);
  const shift = route(shifted)[0]!.lon - route(moved)[0]!.lon;
  expect(shift).toBeGreaterThan(0.1);
  expect(route(shifted)[1]!.lon - route(moved)[1]!.lon).toBeCloseTo(shift, 6);

  await page.getByRole('button', { name: 'Insert after waypoint 1' }).click();
  await expect(markers).toHaveCount(3);
  await page.getByRole('button', { name: 'Delete waypoint 2' }).click();
  await expect(markers).toHaveCount(2);
  // Inserting and deleting a point changes nothing, and the editor knows it.
  await expect(page.getByText('All changes saved')).toBeVisible();
  expect({ ...shifted, aircraft: [] }).toEqual({ ...original, name: 'Routes', aircraft: [] });
});

test('choosing an aircraft in the list brings its route into view', async ({ page }) => {
  await openEditor(page, 'long.json');
  // Far enough even if the map does not glide on after the drag.
  await drag(page, [780, 400], [20, 400]);
  await expect(page.locator('[data-track-id="a2"] svg')).not.toBeInViewport();
  await items(page, 'Aircraft').nth(1).getByRole('button').click();
  await expect(page.locator('[data-track-id="a2"] svg')).toBeInViewport();
  await expect(page.locator('.waypoint').last()).toBeInViewport();
});

test('the preview shows where aircraft will be', async ({ page }) => {
  await openEditor(page, 'long.json');
  const place = () =>
    page
      .locator('.track')
      .evaluateAll((all) => all.map((el) => (el as HTMLElement).style.transform));
  const start = await place();
  await page.getByLabel('Preview').fill('120');
  await expect(page.locator('output')).toHaveText('2:00');
  await expect.poll(place).not.toEqual(start);
  await page.getByLabel('Preview').fill('0');
  await expect.poll(place).toEqual(start);
  await expect(page.getByText('All changes saved')).toBeVisible();
});

const area = ({ zones }: Scenario) => zones.at(-1)!;

test('rectangle zone: draw, move, resize, name, delete', async ({ page, request }) => {
  await openCopy(page, request, 'Rectangle');
  await press(page, 'Zones');
  await press(page, 'Rectangle');
  await expect(page.getByRole('status')).toContainText('Drag from one corner');
  await drag(page, [120, 500], [260, 600]);
  await expect(items(page, 'Zones')).toHaveCount(2);
  // The name is selected, so typing replaces it.
  await expect(page.getByLabel('Zone name')).toBeFocused();
  await page.keyboard.type('No-fly');
  await page.getByLabel('Color').fill('#ff0000');
  const first = area(await save(page, request));
  if (first.shape.kind !== 'rectangle') throw new Error('Not a rectangle');
  expect(first).toMatchObject({ name: 'No-fly', color: '#ff0000' });

  await drag(page, [190, 550], [250, 550]);
  const second = area(await save(page, request));
  if (second.shape.kind !== 'rectangle') throw new Error('Not a rectangle');
  expect(second.shape.southWest.lon).toBeGreaterThan(first.shape.southWest.lon);
  expect(second.shape.southWest.lat).toBeCloseTo(first.shape.southWest.lat, 4);

  await drag(page, [320, 600], [400, 660]);
  const third = area(await save(page, request));
  if (third.shape.kind !== 'rectangle') throw new Error('Not a rectangle');
  expect(third.shape.northEast.lon).toBeGreaterThan(second.shape.northEast.lon);
  expect(third.shape.southWest.lat).toBeLessThan(second.shape.southWest.lat);

  await press(page, 'Delete zone');
  await expect(items(page, 'Zones')).toHaveCount(1);
  expect((await save(page, request)).zones).toHaveLength(1);
});

test('circle zone: draw, resize, and select by clicking', async ({ page, request }) => {
  await openCopy(page, request, 'Circle');
  await press(page, 'Zones');
  await press(page, 'Circle');
  await page.mouse.click(180, 550);
  await page.mouse.move(240, 550, { steps: 8 });
  await page.mouse.click(240, 550);
  await expect(page.getByLabel('Zone name')).toHaveValue('Zone 2');
  const first = area(await save(page, request));
  if (first.shape.kind !== 'circle') throw new Error('Not a circle');

  await drag(page, [240, 550], [280, 550]);
  const second = area(await save(page, request));
  if (second.shape.kind !== 'circle') throw new Error('Not a circle');
  expect(second.shape.radiusNm / first.shape.radiusNm).toBeCloseTo(100 / 60, 1);
  expect(second.shape.center.lon).toBeCloseTo(first.shape.center.lon, 2);

  await page.mouse.click(400, 690);
  await expect(page.getByLabel('Zone name')).toHaveCount(0);
  await page.mouse.click(180, 550);
  await expect(page.getByLabel('Zone name')).toHaveValue('Zone 2');
});

test('freehand zone: draw, reshape, and reload unchanged', async ({ page, request }) => {
  await openCopy(page, request, 'Freehand');
  await press(page, 'Zones');
  await press(page, 'Freehand');
  await page.mouse.move(100, 480);
  await page.mouse.down();
  for (const point of [
    [260, 480],
    [260, 640],
    [120, 620],
  ] as Point[]) {
    await page.mouse.move(...point, { steps: 10 });
  }
  await page.mouse.up();
  await expect(items(page, 'Zones')).toHaveCount(2);
  const first = area(await save(page, request));
  if (first.shape.kind !== 'polygon') throw new Error('Not a polygon');

  await drag(page, [100, 480], [70, 440]);
  const second = area(await save(page, request));
  if (second.shape.kind !== 'polygon') throw new Error('Not a polygon');
  expect(second.shape.corners).toHaveLength(first.shape.corners.length);
  // The whole first corner has moved. A copy left behind would show as a spike.
  const [moved] = first.shape.corners;
  expect(second.shape.corners).not.toContainEqual(moved);
  expect(second.shape.corners.slice(1)).toEqual(first.shape.corners.slice(1));

  await page.reload();
  await press(page, 'Zones');
  await items(page, 'Zones').nth(1).getByRole('button').click();
  await page.getByLabel('Zone name').fill('Renamed');
  expect(area(await save(page, request)).shape).toEqual(second.shape);
});

test('drawing can be canceled halfway, and the map can be moved afterwards', async ({ page }) => {
  await openEditor(page, 'long.json');
  await press(page, 'Zones');
  await press(page, 'Circle');
  await page.mouse.move(200, 550);
  await page.mouse.down();
  await page.mouse.move(260, 550, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(items(page, 'Zones')).toHaveCount(1);
  await expect(page.getByText('All changes saved')).toBeVisible();
  const aircraft = page.locator('[data-track-id="a2"]');
  const before = (await aircraft.boundingBox())!;
  await drag(page, [200, 600], [260, 600]);
  await expect.poll(async () => (await aircraft.boundingBox())!.x).toBeGreaterThan(before.x + 40);
});

test('aircraft fly at their speed, or a chosen number of times faster', async ({
  page,
  request,
}) => {
  await openEditor(page);
  await press(page, 'Add aircraft');
  await page.mouse.click(100, 300);
  await page.mouse.click(700, 300);
  await press(page, 'Finish route');
  await page.getByLabel('Speed (kt)').fill('450');
  const explained = page.getByLabel('Speed on the map', { exact: true });
  await expect(explained).toContainText('at its true speed, 450 kt');

  const x = async () => (await page.locator('.track').boundingBox())!.x;
  /** Pixels flown between the start and one minute later. */
  const flown = async () => {
    await page.getByLabel('Preview').fill('0');
    const start = await x();
    await page.getByLabel('Preview').fill('60');
    await expect.poll(x).toBeGreaterThan(start);
    return (await x()) - start;
  };
  const trueSpeed = await flown();
  await page.getByLabel('Speed multiplier').fill('10');
  await expect(explained).toContainText('450 × 10 = 4500 kt');
  expect((await flown()) / trueSpeed).toBeCloseTo(10, 0);

  await page.getByLabel('Preview').fill('0');
  await press(page, 'Play');
  await expect(page.locator('output')).toHaveText('0:02');
  await press(page, 'Pause');
  const { movementSpeedup, aircraft } = await save(page, request);
  expect(movementSpeedup).toBe(10);
  expect(aircraft[0]!.fields).toMatchObject({ speed: 450, targetAltitude: null });
});

test('route distances and the arrival time are shown', async ({ page }) => {
  await openEditor(page);
  await press(page, 'Add aircraft');
  for (const x of [100, 300, 500]) await page.mouse.click(x, 300);
  await press(page, 'Finish route');
  // Straight north, where one degree is 60 NM: first 2 degrees, then 1.
  for (const [index, lat] of [40, 42, 43].entries()) {
    const waypoint = items(page, 'Waypoints').nth(index);
    await waypoint.getByLabel('Latitude').fill(String(lat));
    await waypoint.getByLabel('Longitude').fill('12');
  }
  await page.getByLabel('Speed (kt)').fill('450');
  await page.getByLabel('Speed multiplier').fill('4');
  await expect(items(page, 'Waypoints').nth(0)).not.toContainText('NM');
  await expect(items(page, 'Waypoints').nth(1)).toContainText('120 NM from waypoint 1');
  await expect(items(page, 'Waypoints').nth(2)).toContainText('60.0 NM from waypoint 2');
  // 180 NM at 1800 kt.
  const summary = page.getByLabel('Route length');
  await expect(summary).toHaveText('180 NM, arrives at 6:00');
  await page.getByLabel('Speed multiplier').fill('1');
  await expect(summary).toHaveText('180 NM, arrives at 24:01, after the run has ended (10:00)');
  await page.getByLabel('Speed (kt)').fill('');
  await expect(summary).toHaveText('180 NM');
});

test('target altitude can be left empty', async ({ page, request }) => {
  await openCopy(page, request, 'No target');
  await items(page, 'Aircraft').first().getByRole('button').click();
  const target = page.getByLabel('Target altitude (ft)');
  await target.fill('');
  expect((await save(page, request)).aircraft[0]!.fields.targetAltitude).toBeNull();
  await page.reload();
  await items(page, 'Aircraft').first().getByRole('button').click();
  await expect(target).toHaveValue('');
  await target.fill('31000');
  expect((await save(page, request)).aircraft[0]!.fields.targetAltitude).toBe(31000);
});

test('mistakes are explained and copies get their own file', async ({ page, request }) => {
  await openCopy(page, request, 'Careful');
  const file = () => new URL(page.url()).searchParams.get('file');
  await items(page, 'Aircraft').first().getByRole('button').click();
  await page.getByLabel('Speed (kt)').fill('');
  await press(page, 'Save');
  await expect(page.getByRole('alert')).toContainText('aircraft[1].fields.speed');
  await page.getByLabel('Speed (kt)').fill('300');
  await save(page, request);
  expect(file()).toBe('careful.json');
  await press(page, 'Save as copy');
  await expect(page.getByRole('alert')).toHaveText('Saved as careful-copy.json');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Careful copy');
  expect(file()).toBe('careful-copy.json');

  await page.goto('/editor?style=blank&file=broken.json');
  await expect(page.getByRole('alert')).toContainText('broken.json cannot be opened');
});

test('save a map area and use it without the online map', async ({ page, request }) => {
  await openCopy(page, request, 'Area');
  // A stand-in for the tile provider: automated tests must not download real tiles.
  const provider = 'https://tiles.openfreemap.org';
  const asked: string[] = [];
  let parallel = 0;
  let mostParallel = 0;
  await page.route(`${provider}/**`, async (route) => {
    const url = route.request().url();
    if (url.endsWith('/planet')) {
      const json = {
        tiles: [`${provider}/v1/{z}/{x}/{y}.pbf`],
        maxzoom: 14,
        attribution: 'Credit',
      };
      return route.fulfill({ json });
    }
    asked.push(url);
    mostParallel = Math.max(mostParallel, ++parallel);
    await new Promise((resolve) => setTimeout(resolve, 2));
    parallel--;
    // Large tiles, so that the size limit is reached.
    return route.fulfill({ body: Buffer.alloc(500_000), contentType: 'application/x-protobuf' });
  });
  await press(page, 'Settings');
  await press(page, 'Save this area');
  await expect(page.getByText(/^Uses the saved map/)).toBeVisible({ timeout: 20_000 });
  expect(mostParallel).toBeLessThanOrEqual(4);
  expect(asked.length).toBeGreaterThan(10);
  expect(asked.length * 500_000).toBeLessThanOrEqual(50_000_000);

  const { map } = await save(page, request);
  const description = await (await request.get(`/api/maps/${map.savedArea}`)).json();
  expect(description).toMatchObject({ attribution: 'Credit', minzoom: 0 });
  expect(description.maxzoom).toBeGreaterThan(2);
  expect(description.bounds[0]).toBeLessThan(map.center.lon);
  expect(description.bounds[2]).toBeGreaterThan(map.center.lon);
  await press(page, 'Use online map');
  expect((await save(page, request)).map.savedArea).toBeUndefined();
});
