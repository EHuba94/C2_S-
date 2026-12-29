import { fieldsSchema, type AircraftFields, type FieldName } from './fields';

const NUMBERS: readonly FieldName[] = ['speed', 'altitude', 'targetAltitude'];

/** Shown to the participant when a typed value cannot be used. */
const HINTS: Record<FieldName, string> = {
  callsign: 'Enter 1 to 40 characters',
  type: 'Choose a type',
  speed: 'Enter a number above 0, up to 3000',
  altitude: 'Enter a number from 0 to 100000',
  targetAltitude: 'Enter a number from 0 to 100000, or leave it empty',
  destination: 'Enter up to 40 characters',
  eta: 'Enter up to 40 characters',
};

export type FieldValue = AircraftFields[FieldName];

export const isNumberField = (name: FieldName) => NUMBERS.includes(name);

export const fieldToText = (value: FieldValue): string => (value === null ? '' : String(value));

/** Turns typed text into a value for this field, or explains what to enter. */
export function parseFieldText(
  name: FieldName,
  text: string,
): { ok: true; value: FieldValue } | { ok: false; hint: string } {
  const trimmed = text.trim();
  const typed = !isNumberField(name) ? trimmed : trimmed === '' ? null : Number(trimmed);
  const result = fieldsSchema.shape[name].safeParse(typed);
  return result.success ? { ok: true, value: result.data } : { ok: false, hint: HINTS[name] };
}
