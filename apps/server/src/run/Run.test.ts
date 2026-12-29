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

beforeEach(() => {
  ms = 0;
  csv = '';
  events = [];
  run = new Run(
    scenario,
    { now: () => 777_000 + ms, wall: () => WALL_START + ms },
    () => ({
      addRows: (text) => (csv += text),
      addEvent: (text) => events.push(JSON.parse(text)),
    }),
    { participant: 'P01' },
  );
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
      ['run_ended', 60],
    ]);
    expect(events[0]).toMatchObject({ participant: 'P01' });
    expect(events[1]).toMatchObject({ reason: 'completed', time: '2026-06-01T12:01:00.000Z' });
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
    const before = run.live;
    everything();
    run.start();
    pass(1200);
    run.pause();
    everything();
    run.start();
    run.stop();
    everything();
    expect(run.live).toBe(before);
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
    expect(run.live.fields.a1!.speed).toBe(100);
    expect(events[2]).toMatchObject({ type: 'field_edited', field: 'speed', from: 450, to: 100 });
    expect(scenario).toEqual(original);
  });
});
