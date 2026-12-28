import { AIRCRAFT_TYPES, holdingPoseAt, type Pose } from '@c2/core';
import type { TrackView } from '../map/TrackRenderer';

interface BenchTrack {
  entry: Pose;
  speedKt: number;
  view: Pick<TrackView, 'id' | 'type' | 'label' | 'color'>;
}

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** Evenly scattered aircraft, always the same for a given count and area. */
export function createScene(count: number, area: Bounds, color: string): BenchTrack[] {
  // Fractional parts of irrational multiples spread points evenly without randomness.
  const spread = (i: number, step: number) => ((i + 0.5) * step) % 1;
  return Array.from({ length: count }, (_, i) => {
    const type = AIRCRAFT_TYPES[i % AIRCRAFT_TYPES.length]!;
    const speedKt = type === 'Helicopter' ? 140 : type === 'Commercial' ? 450 : 600;
    const callsign = `TRK${String(i + 1).padStart(3, '0')}`;
    return {
      entry: {
        lon: area.west + spread(i, 0.7548776662) * (area.east - area.west),
        lat: area.south + spread(i, 0.5698402909) * (area.north - area.south),
        heading: (i * 137.5) % 360,
      },
      speedKt,
      view: {
        id: callsign,
        type,
        color,
        label: `${callsign}\n${speedKt} kt\nFL${200 + (i % 20) * 10}`,
      },
    };
  });
}

/** Moves the aircraft clearly, as in a scenario with a movement speedup. */
const MOVEMENT_SPEEDUP = 20;

export const sceneAt = (scene: readonly BenchTrack[], seconds: number): TrackView[] =>
  scene.map(({ entry, speedKt, view }) => ({
    ...view,
    ...holdingPoseAt(entry, speedKt * MOVEMENT_SPEEDUP, 15, seconds / 3600),
  }));
