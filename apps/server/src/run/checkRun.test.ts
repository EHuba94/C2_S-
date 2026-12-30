import { parseScenario } from '@c2/core';
import { beforeAll, describe, expect, it } from 'vitest';
import demo from '../../../../data/scenarios/demo.json';
import { checkRun } from './checkRun';
import { Run } from './Run';

let csv = '';
let events = '';

/** A real run with a pause, clicks, an alert and both kinds of interventions. */
beforeAll(() => {
  const parsed = parseScenario({ ...demo, durationSeconds: 70 });
  if (!parsed.ok) throw new Error('The demo scenario is invalid');
  let ms = 0;
  const run = new Run(
    parsed.scenario,
    { now: () => ms, wall: () => Date.UTC(2026, 0, 1) + ms },
    () => ({ addRows: (text) => (csv += text), addEvent: (text) => (events += text) }),
  );
  const pass = (duration: number) => {
    for (const end = ms + duration; ms < end; run.advance()) ms = Math.min(end, ms + 70);
  };
  const click = () =>
    run.handle({ type: 'click', target: 'map', x: 1, y: 1, windowSize: [9, 9], button: 'left' });
  run.start();
  pass(2500);
  click();
  run.handle({ type: 'safety_alert' });
  run.signal({ signal: 'HIGH_LOAD' });
  pass(3000);
  run.pause();
  pass(10_000);
  run.start();
  pass(60_000);
  click();
  pass(10_000);
});

const check = (table = csv, log = events) => checkRun(table, log, 70);
const changeRow = (second: number, change: (cells: string[]) => void) =>
  csv
    .split('\n')
    .map((line) => {
      const cells = line.split(',');
      if (cells[1] === String(second)) change(cells);
      return cells.join(',');
    })
    .join('\n');

describe('checkRun', () => {
  it('finds nothing wrong with a normal run', () => {
    expect(check()).toMatchObject({ problems: [], rows: 71, pauses: 1 });
    expect(check().maxTimingErrorMs).toBeLessThan(2);
  });

  it.each<[string, () => { problems: string[] }, RegExp]>([
    ['a missing row', () => check(csv.replace(/\n[^\n]*,30,[^\n]*/, '')), /70 rows instead of 71/],
    ['a wrong click total', () => check(changeRow(9, (c) => (c[6] = '2'))), /9: clicks/],
    ['a wrong alert total', () => check(changeRow(9, (c) => (c[7] = '0'))), /9: safety alerts/],
    ['a wrong intervention', () => check(changeRow(9, (c) => (c[2] = 'NONE'))), /9: active/],
    [
      'a clock change',
      () => check(changeRow(20, (c) => (c[0] = c[0]!.replace(/\.\d+Z/, '.999Z')))),
      /clock changed/,
    ],
    [
      'a run that was cut off',
      () => check(csv, events.trimEnd().split('\n').slice(0, -1).join('\n')),
      /cut off/,
    ],
  ])('notices %s', (_, run, message) => {
    expect(run().problems.join('\n')).toMatch(message);
  });
});
