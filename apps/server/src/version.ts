import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PROGRAM = ['apps/server/src', 'apps/web/src', 'packages/core/src', 'config'];

/**
 * The version recorded with every run: the git commit, if the code was cloned, and a fingerprint
 * of the program's files. Equal fingerprints mean the same program, however it was copied.
 */
export function softwareVersion(root: string): string {
  const files = `files ${fingerprint(root)}`;
  try {
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return `${commit.trim()}, ${files}`;
  } catch {
    return files;
  }
}

function fingerprint(root: string): string {
  const paths = PROGRAM.flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name)),
  ).map((path) => ({ path, name: path.slice(root.length).replaceAll('\\', '/') }));
  paths.push({ path: join(root, 'package-lock.json'), name: 'package-lock.json' });
  const hash = createHash('sha256');
  for (const { path, name } of paths.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    // Git can change line ends when it copies files to Windows.
    hash.update(`${name}\n${readFileSync(path, 'utf8').replaceAll('\r\n', '\n')}\n`);
  }
  return hash.digest('hex').slice(0, 10);
}
