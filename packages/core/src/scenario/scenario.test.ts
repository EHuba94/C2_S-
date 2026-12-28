import { describe, expect, it } from 'vitest';
import demo from '../../../../data/scenarios/demo.json';
import { parseScenario } from './scenario';

type Demo = typeof demo;

const copyOfDemo = (): Demo => JSON.parse(JSON.stringify(demo));

/** Problems reported after changing the demo scenario. */
function problemsAfter(change: (scenario: Demo) => void): string[] {
  const copy = copyOfDemo();
  change(copy);
  const result = parseScenario(copy);
  return result.ok ? [] : result.problems;
}

describe('parseScenario', () => {
  it('accepts the demo scenario without altering it', () => {
    expect(parseScenario(demo)).toEqual({ ok: true, scenario: demo });
  });

  it('gives an identical scenario after saving and loading', () => {
    const first = parseScenario(demo);
    expect(first.ok && parseScenario(JSON.parse(JSON.stringify(first.scenario)))).toEqual(first);
  });

  it('fills in optional settings', () => {
    const copy = copyOfDemo() as { aircraft: { holdingRadiusNm?: number }[] };
    delete copy.aircraft[0]!.holdingRadiusNm;
    const result = parseScenario(copy);
    expect(result.ok && result.scenario.aircraft[0]!.holdingRadiusNm).toBe(5);
  });

  it.each<[string, (s: Demo) => void, RegExp]>([
    [
      'misplaced latitude',
      (s) => (s.aircraft[1]!.route[0]!.lat = 95),
      /^aircraft\[2\]\.route\[1\]\.lat:/,
    ],
    ['single waypoint', (s) => s.aircraft[0]!.route.splice(1), /^aircraft\[1\]\.route:/],
    [
      'repeated waypoint',
      (s) => (s.aircraft[0]!.route[1] = s.aircraft[0]!.route[0]!),
      /same place/,
    ],
    ['zero speed', (s) => (s.aircraft[0]!.fields.speed = 0), /fields\.speed:/],
    ['unknown type', (s) => (s.aircraft[0]!.fields.type = 'Balloon'), /fields\.type:/],
    ['duplicate aircraft id', (s) => (s.aircraft[1]!.id = 'a1'), /Two aircraft have the same id/],
    [
      'duplicate rule name',
      (s) => (s.rules[1]!.name = 'DECLUTTER'),
      /Two rules have the same name/,
    ],
    ['reserved rule name', (s) => (s.rules[0]!.name = 'NONE'), /reserved/],
    ['rule name that breaks the CSV', (s) => (s.rules[0]!.name = 'A|B'), /capital letters/],
    ['same start and end signal', (s) => (s.rules[0]!.revert.signal = 'HIGH_LOAD'), /same signal/],
    [
      'trigger after the end',
      (s) => (s.rules[1]!.trigger.atSecond = 301),
      /after the scenario ends/,
    ],
    ['reversed limits', (s) => Object.assign(s.rules[0]!.match[0]!, { max: 10 }), /min is larger/],
    ['field listed twice', (s) => s.labelFields.push('speed'), /listed twice/],
    ['misspelled setting', (s) => Object.assign(s, { duration: 5 }), /duration/],
  ])('rejects: %s', (_, change, expected) => {
    const problems = problemsAfter(change);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(expected);
  });

  it('explains a file from a newer version', () => {
    expect(problemsAfter((s) => (s.version = 2))).toEqual([expect.stringMatching(/newer version/)]);
  });

  it.each([null, undefined, 'text', 5, [], {}])('rejects %j without crashing', (data) => {
    expect(parseScenario(data).ok).toBe(false);
  });
});
