import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRun } from './run/checkRun';

/** Checks the files of one run: the folder that is given, or else the newest one. */
const runsDir = fileURLToPath(new URL('../../../data/runs', import.meta.url));

try {
  const folder = process.argv[2] ? resolve(process.argv[2]) : newestRun();
  const read = (file: string) => readFileSync(join(folder, file), 'utf8');
  const { durationSeconds } = JSON.parse(read('scenario.json')) as { durationSeconds: number };
  const result = checkRun(read('timeseries.csv'), read('events.jsonl'), durationSeconds);
  console.log(`\n${folder}`);
  console.log(`${result.rows} rows, ${result.events} events, ${result.pauses} pauses`);
  console.log(`Largest timing error: ${result.maxTimingErrorMs.toFixed(0)} ms`);
  if (result.problems.length === 0) console.log('No problems found.\n');
  else {
    console.log(`\nProblems:\n${result.problems.map((text) => `- ${text}`).join('\n')}\n`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`The run cannot be checked: ${(error as Error).message}`);
  process.exitCode = 1;
}

/** Folder names begin with the time of the run. */
function newestRun(): string {
  const newest = existsSync(runsDir) && readdirSync(runsDir).sort().at(-1);
  if (!newest) throw new Error('there are no runs yet');
  return join(runsDir, newest);
}
