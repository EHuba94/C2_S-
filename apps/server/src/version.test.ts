import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { softwareVersion } from './version';

let copy: string;
beforeEach(async () => {
  copy = await mkdtemp(join(tmpdir(), 'c2-version-'));
  for (const path of [
    'apps/server/src',
    'apps/web/src',
    'packages/core/src',
    'config',
    'package-lock.json',
  ]) {
    await cp(path, join(copy, path), { recursive: true });
  }
});
afterEach(() => rm(copy, { recursive: true }));

it('recognizes the same program without git, and notices any change to it', async () => {
  const here = softwareVersion(process.cwd()).match(/files \w{10}$/)![0];
  expect(softwareVersion(copy)).toBe(here);

  const file = join(copy, 'config/map.json');
  const text = await readFile(file, 'utf8');
  await writeFile(file, text.replaceAll('\n', '\r\n'));
  expect(softwareVersion(copy)).toBe(here);
  await writeFile(file, `${text} `);
  expect(softwareVersion(copy)).not.toBe(here);
});
