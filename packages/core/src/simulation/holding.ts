import { bearing, destination, normalizeDegrees, type LonLat } from './geo';

export interface Pose extends LonLat {
  heading: number;
}

/**
 * Position in a right-hand holding circle, `hours` after arriving at `entry`.
 * The circle passes through `entry` along the arrival heading, so there is no jump on arrival.
 */
export function holdingPoseAt(entry: Pose, speedKt: number, radiusNm: number, hours: number): Pose {
  const center = destination(entry, entry.heading + 90, radiusNm);
  const turned = ((speedKt * hours) / radiusNm) * (180 / Math.PI);
  const point = destination(center, bearing(center, entry) + turned, radiusNm);
  return { ...point, heading: normalizeDegrees(bearing(point, center) - 90) };
}
