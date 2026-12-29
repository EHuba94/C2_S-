import type { FieldName } from '@c2/core';

export const FIELD_TITLES: Record<FieldName, string> = {
  callsign: 'Callsign',
  type: 'Type',
  speed: 'Speed',
  altitude: 'Altitude',
  targetAltitude: 'Target altitude',
  destination: 'Destination',
  eta: 'ETA',
};

export const FIELD_UNITS: Partial<Record<FieldName, string>> = {
  speed: 'kt',
  altitude: 'ft',
  targetAltitude: 'ft',
};
