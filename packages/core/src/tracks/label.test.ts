import { expect, it } from 'vitest';
import { FIELD_NAMES, fieldsSchema } from '../scenario/fields';
import { formatLabel } from './label';

const base = { callsign: 'CIV101', type: 'Commercial', speed: 450, altitude: 34000 };

it('shows every chosen field on its own line', () => {
  const fields = fieldsSchema.parse({
    ...base,
    targetAltitude: 0,
    destination: 'Rome',
    eta: '14:35',
  });
  expect(formatLabel(fields, FIELD_NAMES).split('\n')).toEqual([
    'CIV101',
    'Commercial',
    '450 kt',
    '34000 ft',
    'TGT 0 ft',
    'Rome',
    'ETA 14:35',
  ]);
});

it('leaves out fields without a value', () => {
  const fields = fieldsSchema.parse({ ...base, destination: '', eta: '' });
  expect(fields.targetAltitude).toBeNull();
  expect(formatLabel(fields, ['callsign', 'targetAltitude', 'destination', 'eta'])).toBe('CIV101');
});
