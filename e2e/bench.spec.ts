import { expect, test } from './setup';

test('the drawing test measures 100 and 200 aircraft', async ({ page }) => {
  await page.goto('/bench?style=blank&seconds=1');
  await page.getByRole('button', { name: 'Start test' }).click();

  await expect(page.getByRole('status')).toHaveText(/100 aircraft/);
  await expect(page.locator('.track')).toHaveCount(100);
  const first = page.locator('.track').first();
  await expect(first.locator('.track-label')).toContainText('TRK001');
  const position = () => first.evaluate((el: HTMLElement) => el.style.transform);
  const before = await position();
  await expect.poll(position).not.toBe(before);

  await expect(page.getByRole('status')).toHaveText('Finished.', { timeout: 20_000 });
  const cells = await page
    .locator('tbody tr')
    .evaluateAll((rows) => rows.map((row) => row.firstElementChild!.textContent));
  expect(cells).toEqual(['100', '200']);
  await expect(page.locator('.track-overlay')).toHaveCount(0);
});
