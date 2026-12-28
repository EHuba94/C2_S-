import { execFileSync } from 'node:child_process';

/** The git commit in use, recorded with every run. "unknown" if the code was not cloned. */
export function softwareVersion(root: string): string {
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const commit = git('rev-parse', '--short', 'HEAD').trim();
    const changed = git('status', '--porcelain', '--untracked-files=no').trim() !== '';
    return changed ? `${commit} with local changes` : commit;
  } catch {
    return 'unknown';
  }
}
