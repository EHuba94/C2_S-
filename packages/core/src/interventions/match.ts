import type { AircraftFields } from '../scenario/fields';
import type { Rule } from '../scenario/rules';

type Condition = Rule['match'][number];

function meets(fields: AircraftFields, condition: Condition): boolean {
  switch (condition.field) {
    case 'type':
      return condition.isOneOf.includes(fields.type);
    case 'speed':
    case 'altitude':
    case 'targetAltitude': {
      const value = fields[condition.field];
      const { min = -Infinity, max = Infinity } = condition;
      return value !== null && value >= min && value <= max;
    }
    case 'callsign':
    case 'destination':
    case 'eta':
      return fields[condition.field].toLowerCase().includes(condition.contains.toLowerCase());
  }
}

/** Whether a rule applies to an aircraft with these current values. */
export const matches = ({ match }: Rule, fields: AircraftFields): boolean =>
  match.every((condition) => meets(fields, condition));
