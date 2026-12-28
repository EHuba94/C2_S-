import type { EventType } from './events';

/** The state of a run at the moment a row is written. */
export interface RunSnapshot {
  activeInterventions: readonly string[];
  totalTracks: number;
  visibleTracks: number;
  totalZones: number;
}

export interface RowContext {
  second: number;
  wallTimeMs: number;
  state: RunSnapshot;
  /** Events of this type since the run started. */
  total: (type: EventType) => number;
  /** Events of this type since the previous row. */
  sinceLastRow: (type: EventType) => number;
}

export interface Column {
  name: string;
  value: (row: RowContext) => string | number;
}

/** Running total of an event. */
export const cumulative = (name: string, type: EventType): Column => ({
  name,
  value: (row) => row.total(type),
});

/** Number of events in the last second. */
export const instantaneous = (name: string, type: EventType): Column => ({
  name,
  value: (row) => row.sinceLastRow(type),
});

/** A value read from the run when the row is written. */
export const snapshot = (name: string, value: Column['value']): Column => ({ name, value });

/** The CSV columns, in order. To add a metric, add a line here. */
export const COLUMNS: readonly Column[] = [
  snapshot('system_timestamp', (row) => new Date(row.wallTimeMs).toISOString()),
  snapshot('sim_second', (row) => row.second),
  snapshot('active_intervention', ({ state }) => state.activeInterventions.join('|') || 'NONE'),
  snapshot('total_tracks', ({ state }) => state.totalTracks),
  snapshot('visible_tracks', ({ state }) => state.visibleTracks),
  snapshot('total_zones', ({ state }) => state.totalZones),
  cumulative('cumulative_clicks', 'click'),
  cumulative('cumulative_safety_alerts', 'safety_alert'),
];
