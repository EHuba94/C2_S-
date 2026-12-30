import { describe, expect, it } from 'vitest';
import { fieldsSchema } from '../scenario/fields';
import { ruleSchema, type Rule } from '../scenario/rules';
import {
  activeRules,
  applySignal,
  applyTime,
  nextChangeAt,
  NO_INTERVENTIONS,
  visualsOf,
} from './engine';
import { matches } from './match';

const rule = (change: Partial<Rule>): Rule =>
  ruleSchema.parse({
    name: 'RULE',
    match: [],
    trigger: { on: 'time', atSecond: 10 },
    revert: { on: 'duration', seconds: 5 },
    effect: { kind: 'hide' },
    ...change,
  });
const onSignal = (signal: string) => ({ on: 'signal', signal }) as const;

/** Replays a run and lists every start and end with its second. */
function replay(rules: Rule[], signals: [second: number, signal: string][], until = 60) {
  let state = NO_INTERVENTIONS;
  const log: string[] = [];
  const add = (second: number, step: ReturnType<typeof applyTime>) => {
    state = step.state;
    for (const { rule, change, by } of step.transitions) {
      log.push(`${second} ${rule.name} ${change} by ${by}`);
    }
  };
  for (const [second, signal] of [...signals, [until, ''] as const]) {
    for (let next; (next = nextChangeAt(rules, state)) <= second;) {
      add(next, applyTime(rules, state, next));
    }
    if (signal) add(second, applySignal(rules, state, signal, second));
  }
  return log;
}

describe('triggers and reverts', () => {
  it('time, then duration', () => {
    expect(replay([rule({})], [])).toEqual([
      '10 RULE started by time',
      '15 RULE ended by duration',
    ]);
  });

  it('time, then signal; an earlier counter-signal does nothing', () => {
    const rules = [rule({ revert: onSignal('CALM') })];
    expect(
      replay(rules, [
        [3, 'CALM'],
        [20, 'CALM'],
        [30, 'CALM'],
      ]),
    ).toEqual(['10 RULE started by time', '20 RULE ended by signal']);
  });

  it('signal, then duration; repeating the signal does not extend it, but it can start again', () => {
    const rules = [rule({ trigger: onSignal('HIGH') })];
    expect(
      replay(rules, [
        [1.5, 'HIGH'],
        [4, 'HIGH'],
        [20, 'HIGH'],
      ]),
    ).toEqual([
      '1.5 RULE started by signal',
      '6.5 RULE ended by duration',
      '20 RULE started by signal',
      '25 RULE ended by duration',
    ]);
  });

  it('signal, then signal; unknown signals do nothing', () => {
    const rules = [rule({ trigger: onSignal('HIGH'), revert: onSignal('NORMAL') })];
    expect(
      replay(rules, [
        [1, 'OTHER'],
        [2, 'HIGH'],
        [3, 'high'],
        [4, 'NORMAL'],
      ]),
    ).toEqual(['2 RULE started by signal', '4 RULE ended by signal']);
  });

  it('one signal can end one rule and start another', () => {
    const rules = [
      rule({ name: 'B', trigger: onSignal('LOW'), revert: onSignal('HIGH') }),
      rule({ name: 'A', trigger: onSignal('HIGH'), revert: onSignal('LOW') }),
    ];
    expect(
      replay(rules, [
        [1, 'HIGH'],
        [2, 'LOW'],
      ]),
    ).toEqual(['1 A started by signal', '2 A ended by signal', '2 B started by signal']);
  });

  it('several rules at the same second, including second 0', () => {
    const at0 = { on: 'time', atSecond: 0 } as const;
    const rules = [rule({ name: 'A', trigger: at0 }), rule({ name: 'B', trigger: at0 })];
    expect(replay(rules, [], 0)).toEqual(['0 A started by time', '0 B started by time']);
  });
});

const fields = fieldsSchema.parse({
  callsign: 'CIV101',
  type: 'Commercial',
  speed: 450,
  altitude: 34000,
  destination: 'Rome',
  eta: '',
});

describe('matching', () => {
  const test = (...match: Rule['match']) => matches(rule({ match }), fields);

  it('needs every condition, and an empty list matches everything', () => {
    expect(test()).toBe(true);
    expect(test({ field: 'type', isOneOf: ['Helicopter', 'Commercial'] })).toBe(true);
    expect(test({ field: 'type', isOneOf: ['Helicopter'] })).toBe(false);
    expect(test({ field: 'speed', min: 450, max: 450 })).toBe(true);
    expect(test({ field: 'speed', min: 451 })).toBe(false);
    expect(test({ field: 'altitude', max: 33999 })).toBe(false);
    expect(test({ field: 'callsign', contains: 'civ' })).toBe(true);
    expect(test({ field: 'callsign', contains: 'civ' }, { field: 'speed', max: 100 })).toBe(false);
  });

  it('never matches a target altitude that is not set', () => {
    expect(test({ field: 'targetAltitude', min: 0 })).toBe(false);
    expect(test({ field: 'targetAltitude', max: 99999 })).toBe(false);
  });
});

describe('overlapping rules', () => {
  const color = (name: string, value: string, match: Rule['match'] = []) =>
    rule({ name, match, effect: { kind: 'color', color: value } });
  const all = [color('A', '#aa0000'), color('B', '#bb0000')];

  it('the color of the earlier rule wins, and hiding is kept beside it', () => {
    expect(visualsOf(all, { a1: fields })).toEqual({ a1: { color: '#aa0000' } });
    expect(visualsOf([...all, rule({})], { a1: fields })).toEqual({
      a1: { color: '#aa0000', hidden: true },
    });
  });

  it('lists active rules in scenario order and leaves out aircraft that look normal', () => {
    const { state } = applyTime(all, NO_INTERVENTIONS, 10);
    expect(activeRules(all.toReversed(), state).map(({ name }) => name)).toEqual(['B', 'A']);
    const fast = [color('FAST', '#ff0000', [{ field: 'speed', min: 500 }])];
    expect(visualsOf(fast, { a1: fields, a2: { ...fields, speed: 500 } })).toEqual({
      a2: { color: '#ff0000' },
    });
  });
});
