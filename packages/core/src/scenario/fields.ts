import { z } from 'zod';

export const AIRCRAFT_TYPES = ['Commercial', 'Helicopter', 'Fighter Jet'] as const;
export type AircraftType = (typeof AIRCRAFT_TYPES)[number];

const text = z.string().trim().max(40);
const feet = z.number().min(0).max(100_000);

/**
 * The seven fields shown to the participant (PRD 5.2). Speed is in knots, altitudes in feet.
 * Altitude and ETA do not change by themselves during a run.
 */
export const fieldsSchema = z.strictObject({
  callsign: text.min(1),
  type: z.enum(AIRCRAFT_TYPES),
  speed: z.number().positive().max(3000),
  altitude: feet,
  /** Null when the aircraft has no target altitude. */
  targetAltitude: feet.nullable().default(null),
  destination: text,
  eta: text,
});

export type AircraftFields = z.infer<typeof fieldsSchema>;
export type FieldName = keyof AircraftFields;

export const FIELD_NAMES = Object.keys(fieldsSchema.shape) as FieldName[];
