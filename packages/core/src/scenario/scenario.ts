import { z } from 'zod';
import { distanceNm } from '../simulation/geo';
import { FIELD_NAMES, fieldsSchema } from './fields';
import { ruleSchema } from './rules';
import { lonLatSchema, zoneSchema } from './zones';

/** Raise this when the format changes, and convert older files in `parseScenario`. */
export const SCENARIO_VERSION = 1;

/** Also used as a folder name. */
export const savedAreaSchema = z.string().regex(/^[\p{L}\p{N}_-]{1,80}$/u);

const unique = (values: readonly string[]) => new Set(values).size === values.length;

const uniqueBy = <T>(key: (item: T) => string, message: string) =>
  [(items: T[]) => unique(items.map(key)), message] as const;

const fieldList = z.array(z.enum(FIELD_NAMES)).refine(unique, 'A field is listed twice');

export const aircraftSchema = z.strictObject({
  id: z.string().min(1),
  fields: fieldsSchema,
  /** The aircraft starts at the first waypoint, and circles after the last one. */
  route: z
    .array(lonLatSchema)
    .min(2)
    .refine(
      (route) => route.every((point, i) => i === 0 || distanceNm(route[i - 1]!, point) > 0.01),
      'Two waypoints in a row are at the same place',
    ),
  holdingRadiusNm: z.number().positive().max(100).default(5),
});

export const scenarioSchema = z
  .strictObject({
    version: z.literal(SCENARIO_VERSION),
    name: z.string().trim().min(1).max(100),
    durationSeconds: z.number().int().positive().max(86_400),
    /**
     * How many times faster than their displayed speed aircraft move on the map. True speeds are
     * hardly visible on a map of a large area. The run clock and the CSV are not affected.
     */
    movementSpeedup: z.number().min(1).max(100).default(1),
    map: z.strictObject({
      style: z.enum(['clean', 'standard']),
      center: lonLatSchema,
      zoom: z.number().min(0).max(18),
      participantCanMove: z.boolean().default(true),
      /** Folder in `data/maps/` with a saved copy of the Clean map, so that it never changes. */
      savedArea: savedAreaSchema.optional(),
    }),
    labelFields: fieldList,
    editableFields: fieldList,
    aircraft: z
      .array(aircraftSchema)
      .refine(...uniqueBy((a: { id: string }) => a.id, 'Two aircraft have the same id')),
    zones: z
      .array(zoneSchema)
      .refine(...uniqueBy((zone: { id: string }) => zone.id, 'Two zones have the same id')),
    /** Order matters: when two active rules set a color, the earlier one wins. */
    rules: z
      .array(ruleSchema)
      .refine(...uniqueBy((r: { name: string }) => r.name, 'Two rules have the same name')),
  })
  .superRefine(({ rules, durationSeconds }, context) => {
    rules.forEach(({ trigger }, i) => {
      if (trigger.on === 'time' && trigger.atSecond > durationSeconds) {
        context.addIssue({
          code: 'custom',
          path: ['rules', i, 'trigger', 'atSecond'],
          message: 'This is after the scenario ends',
        });
      }
    });
  });

export type Scenario = z.infer<typeof scenarioSchema>;
export type Aircraft = Scenario['aircraft'][number];

export type ParseResult = { ok: true; scenario: Scenario } | { ok: false; problems: string[] };

const formatPath = (path: readonly PropertyKey[]) =>
  path
    .map((part) => (typeof part === 'number' ? `[${part + 1}]` : `.${String(part)}`))
    .join('')
    .replace(/^\./, '');

/** Checks scenario data from a file. Problems are written for researchers; lists count from 1. */
export function parseScenario(data: unknown): ParseResult {
  const version = (data as { version?: unknown } | null)?.version;
  if (typeof version === 'number' && version > SCENARIO_VERSION) {
    return { ok: false, problems: ['This scenario was saved by a newer version of the program'] };
  }
  const result = scenarioSchema.safeParse(data);
  if (result.success) return { ok: true, scenario: result.data };
  return {
    ok: false,
    problems: result.error.issues.map(({ path, message }) =>
      path.length > 0 ? `${formatPath(path)}: ${message}` : message,
    ),
  };
}
