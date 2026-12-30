import type { ParticipantAction, Scenario } from '@c2/core';
import { parseScenario } from '@c2/core';
import { beforeEach, describe, expect, it } from 'vitest';
import demo from '../../../../data/scenarios/demo.json';
import { Run } from './Run';

const parsed = parseScenario({ ...demo, durationSeconds: 60 });
if (!parsed.ok) throw new Error('The demo scenario is invalid');
const scenario: Scenario = parsed.scenario;

const WALL_START = Date.UTC(2026, 5, 1, 12, 0, 0);
let ms = 0;
let csv = '';
let events: Record<string, unknown>[] = [];
let run: Run;

const rows = () =>
  csv
    .trimEnd()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','));
const seconds = () => rows().map((cells) => Number(cells[1]));
const wallOffsets = () => rows().map((cells) => Date.parse(cells[0]!) - WALL_START);
const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

/** Lets time pass with an uneven timer, like a real computer. */
function pass(durationMs: number, steps = [47, 61, 53, 110]) {
  const end = ms + durationMs;
  for (let i = 0; ms < end; i++) {
    ms = Math.min(end, ms + steps[i % steps.length]!);
    run.advance();
  }
}

const create = (withScenario: Scenario) =>
  new Run(
    withScenario,
    { now: () => 777_000 + ms, wall: () => WALL_START + ms },
    () => ({
      addRows: (text) => (csv += text),
      addEvent: (text) => events.push(JSON.parse(text)),
    }),
    { participant: 'P01' },
  );

beforeEach(() => {
  ms = 0;
  csv = '';
  events = [];
  run = create(scenario);
});

describe('Run', () => {
  it('writes nothing before it starts', () => {
    pass(5000);
    run.pause();
    run.stop();
    expect(csv).toBe('');
    expect(events).toEqual([]);
  });

  it('writes one row per second from 0 to the duration, then ends', () => {
    run.start();
    pass(65_000);
    expect(run.status).toBe('ended');
    expect(seconds()).toEqual(upTo(60));
    expect(wallOffsets()).toEqual(upTo(60).map((s) => s * 1000));
    expect(events.map((e) => [e.type, e.sim_seconds])).toEqual([
      ['run_started', 0],
      ['intervention_started', 60],
      ['run_ended', 60],
    ]);
    expect(events[0]).toMatchObject({ participant: 'P01' });
    expect(events[2]).toMatchObject({ reason: 'completed', time: '2026-06-01T12:01:00.000Z' });
  });

  it('fills in every missed second, with the time it was due, after a stall', () => {
    run.start();
    pass(3500);
    pass(7000, [7000]);
    expect(seconds()).toEqual(upTo(10));
    expect(wallOffsets()).toEqual(upTo(10).map((s) => s * 1000));
  });

  it('leaves a gap in real time but not in simulation time after a pause', () => {
    run.start();
    pass(2500);
    run.pause();
    pass(10_000);
    expect(seconds()).toEqual([0, 1, 2]);
    run.start();
    pass(1700);
    expect(seconds()).toEqual([0, 1, 2, 3, 4]);
    expect(wallOffsets()).toEqual([0, 1000, 2000, 12_500 + 500, 12_500 + 1500]);
    expect(events.map((e) => [e.type, e.sim_seconds])).toEqual([
      ['run_started', 0],
      ['run_paused', 2.5],
      ['run_resumed', 2.5],
    ]);
  });

  it('writes the row that is due when paused or stopped between timer ticks', () => {
    run.start();
    pass(1980);
    ms = 2010;
    run.pause();
    expect(seconds()).toEqual([0, 1, 2]);
    run.start();
    ms = 3400;
    run.stop();
    expect(seconds()).toEqual([0, 1, 2, 3]);
    expect(events.at(-1)).toMatchObject({ type: 'run_ended', reason: 'stopped' });
  });

  it('does not count an event in a second that had already passed', () => {
    run.start();
    pass(900);
    ms = 1004;
    run.record('click', { target: 'map' });
    pass(1500);
    const clicks = rows().map((cells) => Number(cells[6]));
    expect(clicks).toEqual([0, 0, 1]);
    expect(events.at(-1)).toMatchObject({ type: 'click', sim_seconds: 1.004, target: 'map' });
  });

  it('reports the aircraft and zones of the scenario', () => {
    run.start();
    expect(rows()[0]!.slice(1)).toEqual(['0', 'NONE', '3', '3', '1', '0', '0']);
  });
});

const click: ParticipantAction = {
  type: 'click',
  target: 'map',
  x: 5,
  y: 6,
  windowSize: [800, 600],
  button: 'left',
};
const zone = {
  id: 'new',
  name: 'Zone 2',
  color: '#ff0000',
  shape: { kind: 'circle' as const, center: { lon: 15, lat: 42 }, radiusNm: 5 },
};

describe('participant actions', () => {
  it('counts clicks and alerts in the row that is written next', () => {
    run.start();
    pass(1500);
    run.handle(click);
    run.handle({ ...click, target: 'safety_alert' });
    run.handle({ type: 'safety_alert' });
    pass(1000);
    expect(rows().map((cells) => cells.slice(6))).toEqual([
      ['0', '0'],
      ['0', '0'],
      ['2', '1'],
    ]);
    expect(events[1]).toMatchObject({ type: 'click', target: 'map', x: 5, y: 6, sim_seconds: 1.5 });
  });

  it('ignores all input before the start, while paused and after the end', () => {
    const everything = () => {
      run.handle(click);
      run.handle({ type: 'safety_alert' });
      run.handle({ type: 'edit_field', aircraftId: 'a1', field: 'speed', value: 100 });
      run.handle({ type: 'add_zone', zone });
    };
    const before = run.view;
    everything();
    run.start();
    pass(1200);
    run.pause();
    everything();
    run.start();
    run.stop();
    everything();
    expect(run.view).toBe(before);
    expect(events.map(({ type }) => type)).toEqual([
      'run_started',
      'run_paused',
      'run_resumed',
      'run_ended',
    ]);
  });

  it('counts zones and records edits without changing the scenario', () => {
    const original = structuredClone(scenario);
    run.start();
    run.handle({ type: 'add_zone', zone });
    run.handle({ type: 'edit_field', aircraftId: 'a1', field: 'speed', value: 100 });
    pass(1000);
    run.handle({ type: 'delete_zone', zoneId: 'new' });
    pass(1000);
    expect(rows().map((cells) => cells[5])).toEqual(['1', '2', '1']);
    expect(run.view.live.fields.a1!.speed).toBe(100);
    expect(events[2]).toMatchObject({ type: 'field_edited', field: 'speed', from: 450, to: 100 });
    expect(scenario).toEqual(original);
  });
});

describe('repeated runs', () => {
  it('give the same table for the same input, however unevenly the computer keeps up', () => {
    const table = (steps: number[]) => {
      ms = 0;
      csv = '';
      run = create(scenario);
      run.start();
      pass(1400, steps);
      run.signal({ signal: 'HIGH_LOAD' });
      run.handle({ type: 'safety_alert' });
      pass(2300, steps);
      run.handle({ type: 'edit_field', aircraftId: 'a2', field: 'altitude', value: 31_000 });
      pass(6000, steps);
      run.signal({ signal: 'NORMAL_LOAD' });
      pass(60_000, steps);
      return csv;
    };
    const regular = table([50]);
    expect(rows()).toHaveLength(61);
    expect(table([13, 170, 90])).toBe(regular);
    expect(table([4700, 20, 1900])).toBe(regular);
  });
});

describe('interventions', () => {
  const column = (index: number) => rows().map((cells) => cells[index]);

  it('applies the schedule before the row of that second, and reverts on time', () => {
    const rules = scenario.rules.map((rule) =>
      rule.name === 'HIGHLIGHT' ? { ...rule, trigger: { on: 'time' as const, atSecond: 2 } } : rule,
    );
    rules[1] = { ...rules[1]!, revert: { on: 'duration', seconds: 2 }, effect: { kind: 'hide' } };
    run = create({ ...scenario, rules });
    run.start();
    // One long stall must give the same result as regular updates.
    pass(5500, [5500]);
    expect(column(2)).toEqual(['NONE', 'NONE', 'HIGHLIGHT', 'HIGHLIGHT', 'NONE', 'NONE']);
    expect(column(4)).toEqual(['3', '3', '2', '2', '3', '3']);
    expect(events.slice(1)).toMatchObject([
      { type: 'intervention_started', sim_seconds: 2, by: 'time', aircraftIds: ['a3'] },
      { type: 'intervention_ended', sim_seconds: 4, by: 'duration' },
    ]);
    expect(Date.parse(String(events[1]!.time)) - WALL_START).toBe(2000);
  });

  it('starts at second 0 after the run itself, and is in the first row', () => {
    const [first] = scenario.rules;
    run = create({
      ...scenario,
      rules: [{ ...first!, trigger: { on: 'time', atSecond: 0 } }],
    });
    run.start();
    expect(events.map(({ type }) => type)).toEqual(['run_started', 'intervention_started']);
    expect(column(2)).toEqual(['DECLUTTER']);
  });

  it('reacts to signals, and an edit can bring an aircraft under a rule or free it', () => {
    run.start();
    pass(1500);
    expect(run.signal({ signal: 'HIGH_LOAD', source: 'model' })).toEqual({
      run: 'running',
      started: ['DECLUTTER'],
      ended: [],
    });
    expect(run.view.visuals).toEqual({ a1: { hidden: true } });
    const altitude = (aircraftId: string, value: number) =>
      run.handle({ type: 'edit_field', aircraftId, field: 'altitude', value });
    altitude('a2', 30_000);
    expect(run.view.visuals).toEqual({ a1: { hidden: true }, a2: { hidden: true } });
    pass(1000);
    altitude('a1', 29_999);
    altitude('a2', 1000);
    expect(run.view.visuals).toEqual({});
    pass(1000);
    expect(run.signal({ signal: 'NORMAL_LOAD' }).ended).toEqual(['DECLUTTER']);
    pass(1000);
    expect(column(2)).toEqual(['NONE', 'NONE', 'DECLUTTER', 'DECLUTTER', 'NONE']);
    expect(column(4)).toEqual(['3', '3', '1', '3', '3']);
    expect(events[1]).toMatchObject({
      type: 'signal_received',
      signal: 'HIGH_LOAD',
      source: 'model',
      started: ['DECLUTTER'],
      sim_seconds: 1.5,
    });
  });

  it('leaves the files of a finished run alone', () => {
    run.start();
    run.stop();
    expect(run.signal({ signal: 'HIGH_LOAD' })).toEqual({ run: 'ended', started: [], ended: [] });
    expect(events.at(-1)).toMatchObject({ type: 'run_ended' });
  });

  it('records signals during a pause without effect, and stops fixed durations', () => {
    const [first] = scenario.rules;
    run = create({ ...scenario, rules: [{ ...first!, revert: { on: 'duration', seconds: 3 } }] });
    run.signal({ signal: 'HIGH_LOAD' });
    run.start();
    pass(1000);
    run.signal({ signal: 'HIGH_LOAD' });
    pass(1000);
    run.pause();
    pass(60_000);
    expect(run.signal({ signal: 'HIGH_LOAD' })).toEqual({ run: 'paused', started: [], ended: [] });
    run.start();
    pass(3000);
    expect(column(2)).toEqual(['NONE', 'NONE', 'DECLUTTER', 'DECLUTTER', 'NONE', 'NONE']);
  });
});
