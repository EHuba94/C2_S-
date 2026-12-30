import { z } from 'zod';
import { AIRCRAFT_TYPES } from './fields';
import { colorSchema } from './zones';

/** One test on an aircraft's current field value, including any participant edit. */
const conditionSchema = z.discriminatedUnion('field', [
  z.strictObject({
    field: z.literal('type'),
    isOneOf: z.array(z.enum(AIRCRAFT_TYPES)).min(1),
  }),
  z
    .strictObject({
      field: z.enum(['speed', 'altitude', 'targetAltitude']),
      /** Both limits are inclusive. */
      min: z.number().optional(),
      max: z.number().optional(),
    })
    .refine(({ min, max }) => min !== undefined || max !== undefined, 'Set min, max or both')
    .refine(({ min, max }) => (min ?? -Infinity) <= (max ?? Infinity), 'min is larger than max'),
  z.strictObject({
    field: z.enum(['callsign', 'destination', 'eta']),
    contains: z.string().min(1),
  }),
]);

export const signalNameSchema = z.string().trim().min(1).max(60);

const triggerSchema = z.discriminatedUnion('on', [
  z.strictObject({ on: z.literal('time'), atSecond: z.number().int().min(0) }),
  z.strictObject({ on: z.literal('signal'), signal: signalNameSchema }),
]);

const revertSchema = z.discriminatedUnion('on', [
  z.strictObject({ on: z.literal('duration'), seconds: z.number().int().positive() }),
  z.strictObject({ on: z.literal('signal'), signal: signalNameSchema }),
]);

const effectSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('hide') }),
  z.strictObject({ kind: z.literal('color'), color: colorSchema }),
]);

export const ruleSchema = z
  .strictObject({
    /** Written to the CSV, where several active names are joined with "|". */
    name: z
      .string()
      .regex(/^[A-Z][A-Z0-9_]*$/, 'Use capital letters, digits and underscores, such as DECLUTTER')
      .refine((name) => name !== 'NONE', 'NONE is reserved for "no active intervention"'),
    /** An aircraft must meet every condition. An empty list matches all aircraft. */
    match: z.array(conditionSchema),
    trigger: triggerSchema,
    revert: revertSchema,
    effect: effectSchema,
  })
  .refine(
    ({ trigger, revert }) =>
      trigger.on !== 'signal' || revert.on !== 'signal' || trigger.signal !== revert.signal,
    { path: ['revert', 'signal'], message: 'The same signal cannot both start and end a rule' },
  );

export type Rule = z.infer<typeof ruleSchema>;
