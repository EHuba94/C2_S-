import { test as base, expect } from '@playwright/test';

/**
 * Fails a test that contacts any outside host. The OpenStreetMap tile policy forbids automated
 * map browsing, and tests must also pass without internet access.
 */
export const test = base.extend<{ localOnly: void }>({
  localOnly: [
    async ({ page }, use) => {
      const outside: string[] = [];
      await page.route(
        (url) => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1',
        (route) => {
          outside.push(route.request().url());
          return route.abort();
        },
      );
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await use();
      expect(outside, 'requests to outside hosts').toEqual([]);
      expect(errors, 'page errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
