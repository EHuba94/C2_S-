import type { AircraftFields, FieldName } from '../scenario/fields';

const FORMAT: { [F in FieldName]: (value: AircraftFields[F]) => string } = {
  callsign: (value) => value,
  type: (value) => value,
  speed: (value) => `${value} kt`,
  altitude: (value) => `${value} ft`,
  targetAltitude: (value) => `TGT ${value} ft`,
  destination: (value) => value,
  eta: (value) => `ETA ${value}`,
};

const formatField = <F extends FieldName>(fields: AircraftFields, name: F) =>
  FORMAT[name](fields[name]);

/** Text of the label shown next to an aircraft, one line per chosen field that has a value. */
export const formatLabel = (fields: AircraftFields, names: readonly FieldName[]): string =>
  names
    .filter((name) => fields[name] !== null && fields[name] !== '')
    .map((name) => formatField(fields, name))
    .join('\n');
