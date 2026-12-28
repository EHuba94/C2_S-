import type { AircraftType } from '@c2/core';

/** What the map needs to draw one aircraft. It carries no rules or simulation state. */
export interface TrackView {
  id: string;
  lon: number;
  lat: number;
  heading: number;
  type: AircraftType;
  label: string;
  color: string;
  hidden?: boolean;
}

export interface TrackRenderer {
  /** Draws exactly these aircraft; call once per frame. */
  render(tracks: readonly TrackView[]): void;
  destroy(): void;
}
