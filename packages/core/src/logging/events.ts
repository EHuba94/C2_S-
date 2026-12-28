/** Everything the event file can record. Clicks, alerts, edits and signals arrive with M4 and M5. */
export type EventType =
  'run_started' | 'run_paused' | 'run_resumed' | 'run_ended' | 'click' | 'safety_alert';

export type EventDetails = Record<string, unknown>;
