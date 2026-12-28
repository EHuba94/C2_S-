import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { parseScenario, type ParseResult, type ScenarioListItem } from '@c2/core';

/** Reads and checks one scenario file. `file` must be a plain name inside `dir`. */
export async function loadScenario(dir: string, file: string): Promise<ParseResult> {
  if (basename(file) !== file || file.includes('\\') || !file.endsWith('.json')) {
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
