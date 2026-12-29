import type { Scenario } from '../scenario/scenario';

/**
 * The part of a scenario the participant window receives. The scenario name, duration and rules
 * are left out on purpose: they would reveal the design of the experiment. The aircraft are those
 * of the scenario and decide how they fly; what the participant sees of them is the live state.
 */
export type ParticipantSession = Pick<
  Scenario,
  'map' | 'movementSpeedup' | 'labelFields' | 'editableFields' | 'aircraft'
> & { id: string };

export const createParticipantSession = (
  id: string,
  { map, movementSpeedup, labelFields, editableFields, aircraft }: Scenario,
): ParticipantSession => ({
  id,
  map,
  movementSpeedup,
  labelFields,
  editableFields,
  aircraft,
});
