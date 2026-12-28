import type { Scenario } from '../scenario/scenario';

/**
 * The part of a scenario the participant window receives. The scenario name, duration and rules
 * are left out on purpose: they would reveal the design of the experiment.
 */
export type ParticipantSession = Pick<
  Scenario,
  'map' | 'labelFields' | 'editableFields' | 'aircraft' | 'zones'
> & { id: string };

export const createParticipantSession = (
  id: string,
  { map, labelFields, editableFields, aircraft, zones }: Scenario,
): ParticipantSession => ({ id, map, labelFields, editableFields, aircraft, zones });
