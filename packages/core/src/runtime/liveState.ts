import type { EventDetails, EventType } from '../logging/events';
import type { ParticipantAction } from '../protocol/participantActions';
import { addZone, removeZone, updateZone } from '../scenario/edit';
import { fieldsSchema, type AircraftFields, type FieldName } from '../scenario/fields';
import type { Scenario } from '../scenario/scenario';
import type { Zone } from '../scenario/zones';

/**
 * What the participant can change during a run. It is separate from the scenario, which decides
 * how aircraft move, so an edited speed can never change a flight.
 */
export interface LiveState {
  /** Displayed values by aircraft id. */
  readonly fields: Readonly<Record<string, AircraftFields>>;
  readonly zones: readonly Zone[];
}

export const createLiveState = ({
  aircraft,
  zones,
}: Pick<Scenario, 'aircraft' | 'zones'>): LiveState => ({
  fields: Object.fromEntries(aircraft.map(({ id, fields }) => [id, fields])),
  zones,
});

export interface Change {
  state: LiveState;
  event: { type: EventType; details: EventDetails };
}

/**
 * Applies a participant's action. Returns null if it changes nothing or is not allowed. The
 * participant window uses this to respond at once, and the server to decide what is recorded.
 */
export function applyAction(
  state: LiveState,
  action: ParticipantAction,
  editableFields: readonly FieldName[],
): Change | null {
  switch (action.type) {
    case 'click':
    case 'safety_alert':
      return null;

    case 'edit_field': {
      const { aircraftId, field } = action;
      const fields = state.fields[aircraftId];
      if (!fields || !editableFields.includes(field)) return null;
      const edited = fieldsSchema.safeParse({ ...fields, [field]: action.value });
      if (!edited.success || edited.data[field] === fields[field]) return null;
      return {
        state: { ...state, fields: { ...state.fields, [aircraftId]: edited.data } },
        event: {
          type: 'field_edited',
          details: {
            aircraftId,
            callsign: fields.callsign,
            field,
            from: fields[field],
            to: edited.data[field],
          },
        },
      };
    }

    case 'add_zone': {
      const { zone } = action;
      if (state.zones.some(({ id }) => id === zone.id)) return null;
      return {
        state: { ...state, zones: [...state.zones, zone] },
        event: { type: 'zone_added', details: { zone } },
      };
    }

    case 'edit_zone': {
      const { zone } = action;
      const before = state.zones.find(({ id }) => id === zone.id);
      if (!before || JSON.stringify(before) === JSON.stringify(zone)) return null;
      return {
        state: updateZone(state, zone.id, zone),
        event: { type: 'zone_edited', details: { from: before, to: zone } },
      };
    }

    case 'delete_zone': {
      const zone = state.zones.find(({ id }) => id === action.zoneId);
      if (!zone) return null;
      return {
        state: removeZone(state, zone.id),
        event: { type: 'zone_deleted', details: { zone } },
      };
    }
  }
}

/** A newly drawn zone with the next free name. */
export const createZone = (state: LiveState, id: string, shape: Zone['shape']): Zone =>
  addZone(state, id, shape).zones.at(-1)!;
