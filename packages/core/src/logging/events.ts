/** Everything the event file can record. */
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
  | 'zone_deleted'
  | 'signal_received'
  | 'intervention_started'
  | 'intervention_ended';

export type EventDetails = Record<string, unknown>;
