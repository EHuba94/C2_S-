import type { Rule } from '../scenario/rules';

/** Changes to how an aircraft is drawn. An empty object means the normal appearance. */
export interface Visual {
  hidden?: true;
  color?: string;
}

type Effect = Rule['effect'];

/**
 * What each kind of effect does. To add one, add its settings to `effectSchema`, its result to
 * `Visual`, and a line here.
 */
const EFFECTS: { [K in Effect['kind']]: (effect: Extract<Effect, { kind: K }>) => Visual } = {
  hide: () => ({ hidden: true }),
  color: ({ color }) => ({ color }),
};

const apply = <K extends Effect['kind']>(effect: Extract<Effect, { kind: K }>): Visual =>
  EFFECTS[effect.kind as K](effect);

/** Combines the effects of several rules. For the same property, the earlier rule wins. */
export const combineEffects = (rules: readonly Rule[]): Visual =>
  rules.reduceRight<Visual>((later, { effect }) => ({ ...later, ...apply(effect) }), {});
