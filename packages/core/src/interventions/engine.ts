import type { AircraftFields } from '../scenario/fields';
import type { Rule } from '../scenario/rules';
import { combineEffects, type Visual } from './effects';
import { matches } from './match';

/** Which rules are active. It is plain data, changed only by the functions below. */
export interface InterventionState {
  /** Names of active rules, with the second at which each ends by itself. */
  readonly active: ReadonlyMap<string, number | null>;
  /** Rules started by the schedule. Each does so once per run. */
  readonly scheduled: ReadonlySet<string>;
}

export interface Transition {
  rule: Rule;
  change: 'started' | 'ended';
  by: 'time' | 'duration' | 'signal';
}

export interface Step {
  state: InterventionState;
  transitions: Transition[];
}

export const NO_INTERVENTIONS: InterventionState = { active: new Map(), scheduled: new Set() };

/** Ends come before starts, so that at a handover no second shows both. */
function apply(state: InterventionState, second: number, transitions: Transition[]): Step {
  const active = new Map(state.active);
  const scheduled = new Set(state.scheduled);
  for (const { rule, change, by } of transitions) {
    if (change === 'ended') active.delete(rule.name);
    else {
      const { revert } = rule;
      active.set(rule.name, revert.on === 'duration' ? second + revert.seconds : null);
      if (by === 'time') scheduled.add(rule.name);
    }
  }
  return { state: { active, scheduled }, transitions };
}

/** The next second at which a rule starts or ends by itself, or Infinity. */
export function nextChangeAt(rules: readonly Rule[], state: InterventionState): number {
  const starts = rules.flatMap(({ name, trigger }) =>
    trigger.on === 'time' && !state.scheduled.has(name) ? [trigger.atSecond] : [],
  );
  const ends = [...state.active.values()].filter((second) => second !== null);
  return Math.min(Infinity, ...starts, ...ends);
}

/** Starts and ends all rules that are due. Call it for each time that `nextChangeAt` gives. */
export function applyTime(rules: readonly Rule[], state: InterventionState, second: number): Step {
  const ended = rules.filter(({ name }) => (state.active.get(name) ?? Infinity) <= second);
  const started = rules.filter(
    ({ name, trigger }) =>
      trigger.on === 'time' && !state.scheduled.has(name) && trigger.atSecond <= second,
  );
  return apply(state, second, [
    ...ended.map((rule) => ({ rule, change: 'ended', by: 'duration' }) as const),
    ...started.map((rule) => ({ rule, change: 'started', by: 'time' }) as const),
  ]);
}

/** A signal for a rule that is already active changes nothing and does not extend it. */
export function applySignal(
  rules: readonly Rule[],
  state: InterventionState,
  signal: string,
  second: number,
): Step {
  const isActive = ({ name }: Rule) => state.active.has(name);
  const waitsFor = (when: Rule['trigger'] | Rule['revert']) =>
    when.on === 'signal' && when.signal === signal;
  const ended = rules.filter((rule) => isActive(rule) && waitsFor(rule.revert));
  const started = rules.filter((rule) => !isActive(rule) && waitsFor(rule.trigger));
  return apply(state, second, [
    ...ended.map((rule) => ({ rule, change: 'ended', by: 'signal' }) as const),
    ...started.map((rule) => ({ rule, change: 'started', by: 'signal' }) as const),
  ]);
}

/** Active rules in the order of the scenario, which is also their priority. */
export const activeRules = (rules: readonly Rule[], state: InterventionState): Rule[] =>
  rules.filter(({ name }) => state.active.has(name));

/** Changed appearances by aircraft id. Aircraft that look normal are left out. */
export function visualsOf(
  active: readonly Rule[],
  fields: Readonly<Record<string, AircraftFields>>,
): Record<string, Visual> {
  return Object.fromEntries(
    Object.entries(fields)
      .map(([id, values]) => {
        const applying = active.filter((rule) => matches(rule, values));
        return [id, combineEffects(applying)] as const;
      })
      .filter(([, visual]) => Object.keys(visual).length > 0),
  );
}
