/** Everything the event file can record. Signals and interventions arrive with M5. */
export type EventType =
  | 'run_started'
  | 'run_paused'
  | 'run_resumed'
  | 'run_ended'
  | 'click'
  | 'safety_alert'
  | 'field_edited'
  | 'zone_added'
  | 'zone_edited'
  | 'zone_deleted';

export type EventDetails = Record<string, unknown>;
