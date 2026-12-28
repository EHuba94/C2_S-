import type { Page } from '@playwright/test';
import type { ZoneEditor } from '../apps/web/src/map/ZoneEditor';
import { expect, test } from './setup';

type Point = [x: number, y: number];

const zones = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { zoneEditor: ZoneEditor }).zoneEditor.zones().map((zone) => ({
      shape: zone.properties.mode,
      color: zone.properties.color,
      ring: zone.geometry.coordinates[0] as [number, number][],
    })),
  );

type Ring = Awaited<ReturnType<typeof zones>>[number]['ring'];
const box = (ring: Ring) => {
  const lons = ring.map(([lon]) => lon);
  const lats = ring.map(([, lat]) => lat);
  const [west, east] = [Math.min(...lons), Math.max(...lons)];
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  return {
    width: east - west,
    height: north - south,
    x: (east + west) / 2,
    y: (north + south) / 2,
  };
};

async function drag(page: Page, from: Point, to: Point) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 12 });
  await page.mouse.up();
}

async function drawByTwoClicks(page: Page, tool: string, from: Point, to: Point) {
  await page.getByRole('button', { name: tool }).click();
  await page.mouse.click(...from);
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.click(...to);
  await expect(page.getByRole('status')).toHaveText('Zones: 1');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/zones?style=blank');
  await expect(page.getByRole('status')).toHaveText('Zones: 0');
});

test('rectangle: draw, move, resize', async ({ page }) => {
  await drawByTwoClicks(page, 'Rectangle', [400, 300], [600, 450]);
  const [drawn] = await zones(page);
  expect(drawn!.shape).toBe('rectangle');
  const a = box(drawn!.ring);

  await drag(page, [500, 375], [560, 375]);
  const b = box((await zones(page))[0]!.ring);
  expect(b.x).toBeGreaterThan(a.x);
  expect(b.width).toBeCloseTo(a.width, 4);

  await drag(page, [660, 450], [760, 520]);
  const c = box((await zones(page))[0]!.ring);
  expect(c.width).toBeGreaterThan(b.width * 1.3);
  expect(c.height).toBeGreaterThan(b.height * 1.3);
});

test('circle: draw, move, resize', async ({ page }) => {
  await drawByTwoClicks(page, 'Circle', [500, 400], [600, 400]);
  const [drawn] = await zones(page);
  expect(drawn!.shape).toBe('circle');
  const a = box(drawn!.ring);

  await drag(page, [500, 400], [560, 400]);
  const b = box((await zones(page))[0]!.ring);
  expect(b.x).toBeGreaterThan(a.x);

  await drag(page, [660, 400], [720, 400]);
  const c = box((await zones(page))[0]!.ring);
  expect(c.width).toBeGreaterThan(b.width * 1.3);
  expect(c.x).toBeCloseTo(b.x, 1);
});

test('freehand polygon: draw, move, reshape, recolor, delete', async ({ page }) => {
  await page.getByRole('button', { name: 'Freehand polygon' }).click();
  await page.mouse.click(400, 300);
  for (const point of [
    [600, 300],
    [600, 500],
    [420, 480],
  ] as Point[]) {
    await page.mouse.move(...point, { steps: 10 });
  }
  await page.mouse.click(420, 480);
  await expect(page.getByRole('status')).toHaveText('Zones: 1');
  const [drawn] = await zones(page);
  expect(drawn!.shape).toBe('freehand');
  const a = box(drawn!.ring);

  await drag(page, [520, 400], [560, 400]);
  const b = box((await zones(page))[0]!.ring);
  expect(b.x).toBeGreaterThan(a.x);
  expect(b.width).toBeCloseTo(a.width, 4);

  await drag(page, [440, 300], [380, 240]);
  const c = box((await zones(page))[0]!.ring);
  expect(c.width).toBeGreaterThan(b.width);

  await page.getByRole('button', { name: 'Make red' }).click();
  expect((await zones(page))[0]!.color).toBe('#ff5c7a');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('status')).toHaveText('Zones: 0');
});
