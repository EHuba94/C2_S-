import { expect, it } from 'vitest';
import demo from '../../../../data/scenarios/demo.json';
import { parseScenario } from '../scenario/scenario';
import { formatLabel } from '../tracks/label';
import { createParticipantSession } from './participantSession';

const result = parseScenario(demo);
if (!result.ok) throw new Error('The demo scenario is invalid');
const { scenario } = result;

it('sends the participant nothing about the experiment design', () => {
  const session = createParticipantSession('x', scenario);
  expect(Object.keys(session).sort()).toEqual(
    ['aircraft', 'editableFields', 'id', 'labelFields', 'map', 'movementSpeedup', 'zones'].sort(),
  );
  expect(JSON.stringify(session)).not.toMatch(/HIGH_LOAD|DECLUTTER|HIGHLIGHT|"Demo"/);
});

it('formats the chosen label fields in the chosen order', () => {
  const { fields } = scenario.aircraft[0]!;
  expect(formatLabel(fields, ['callsign', 'altitude', 'eta'])).toBe('CIV101\n34000 ft\nETA 14:35');
  expect(formatLabel(fields, [])).toBe('');
});
