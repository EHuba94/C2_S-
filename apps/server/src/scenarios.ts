import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { parseScenario, type ParseResult, type Scenario, type ScenarioListItem } from '@c2/core';
import { slug } from './slug';

const isScenarioFile = (file: string) =>
  basename(file) === file && !file.includes('\\') && file.endsWith('.json');

/** Reads and checks one scenario file. `file` must be a plain name inside `dir`. */
export async function loadScenario(dir: string, file: string): Promise<ParseResult> {
  if (!isScenarioFile(file)) {
    return { ok: false, problems: ['This is not a scenario file name'] };
  }
  try {
    return parseScenario(JSON.parse(await readFile(join(dir, file), 'utf8')));
  } catch (error) {
    const reason =
      error instanceof SyntaxError ? 'The file is not valid JSON' : 'The file cannot be read';
    return { ok: false, problems: [`${reason}: ${(error as Error).message}`] };
  }
}

export async function listScenarios(dir: string): Promise<ScenarioListItem[]> {
  const files = (await readdir(dir)).filter((file) => file.endsWith('.json')).sort();
  return Promise.all(
    files.map(async (file) => {
      const result = await loadScenario(dir, file);
      return result.ok
        ? { file, name: result.scenario.name, problems: [] }
        : { file, name: file, problems: result.problems };
    }),
  );
}

const toText = (scenario: Scenario) => `${JSON.stringify(scenario, null, 2)}\n`;

/** Saves a new scenario under a free file name made from its name, and returns that file name. */
export async function createScenario(dir: string, scenario: Scenario): Promise<string> {
  const name = slug(scenario.name).toLowerCase() || 'scenario';
  for (let number = 1; ; number++) {
    const file = number === 1 ? `${name}.json` : `${name}-${number}.json`;
    try {
      await writeFile(join(dir, file), toText(scenario), { flag: 'wx' });
      return file;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
}

/** Replaces a scenario file in one step, so a crash cannot leave a half-written file. */
export async function replaceScenario(dir: string, file: string, scenario: Scenario) {
  if (!isScenarioFile(file)) throw new Error('This is not a scenario file name');
  const temporary = join(dir, `${file}.tmp`);
  await writeFile(temporary, toText(scenario));
  await rename(temporary, join(dir, file));
}
