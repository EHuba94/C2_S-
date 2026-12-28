import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Scenario } from '@c2/core';
import type { RunOutput } from './Run';

const slug = (text: string) =>
  text
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

/** A file that keeps unsaved text and tries again with the next line if the disk fails. */
class AppendFile {
  private unsaved = '';

  constructor(private readonly path: string) {
    writeFileSync(path, '', { flag: 'wx' });
  }

  add(text: string): void {
    this.unsaved += text;
    appendFileSync(this.path, this.unsaved);
    this.unsaved = '';
  }
}

/** The results of one run in `data/runs/`. Lines are saved as they are produced. */
export class RunFolder implements RunOutput {
  readonly id: string;
  /** The whole table, also kept in memory so the download works even if the disk fails. */
  csv = '';
  problem: string | null = null;
  private readonly rows: AppendFile;
  private readonly events: AppendFile;

  constructor(runsDir: string, startedAt: Date, scenario: Scenario, participantCode: string) {
    const stamp = startedAt.toISOString().replace(/[:.]/g, '-');
    this.id = [stamp, slug(scenario.name), participantCode].filter(Boolean).join('_');
    const folder = join(runsDir, this.id);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'scenario.json'), JSON.stringify(scenario, null, 2));
    this.rows = new AppendFile(join(folder, 'timeseries.csv'));
    this.events = new AppendFile(join(folder, 'events.jsonl'));
  }

  addRows(text: string): void {
    this.csv += text;
    this.save(this.rows, text);
  }

  addEvent(text: string): void {
    this.save(this.events, text);
  }

  private save(file: AppendFile, text: string): void {
    try {
      file.add(text);
      this.problem = null;
    } catch (error) {
      this.problem = (error as Error).message;
    }
  }
}
