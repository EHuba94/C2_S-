import { bearing, destination, distanceNm, type LonLat } from './geo';
import type { Flight } from './flight';

const STEP_NM = 20;
const CIRCLE_POINTS = 64;

/** Keeps neighboring points on the same side of the map when a line crosses 180 degrees. */
const unwrap = (points: LonLat[]): LonLat[] => {
  let previous = points[0]?.lon ?? 0;
  return points.map(({ lon, lat }) => {
    const near = lon - 360 * Math.round((lon - previous) / 360);
    previous = near;
    return { lon: near, lat };
  });
};

/** The line an aircraft follows along its route, for drawing on a map. */
export function routeLine({ legs }: Flight): LonLat[] {
  const points = legs.flatMap(({ from, to, lengthNm }) => {
    const steps = Math.ceil(lengthNm / STEP_NM);
    const course = bearing(from, to);
    return Array.from({ length: steps }, (_, i) =>
      destination(from, course, (lengthNm * i) / steps),
    );
  });
  return unwrap([...points, legs.at(-1)!.to]);
}

export const circleLine = (center: LonLat, radiusNm: number): LonLat[] =>
  unwrap(
    Array.from({ length: CIRCLE_POINTS + 1 }, (_, i) =>
      destination(center, -((i % CIRCLE_POINTS) * 360) / CIRCLE_POINTS, radiusNm),
    ),
  );

/** The circle an aircraft flies after its last waypoint, for drawing on a map. */
export const holdingLine = ({ arrival, holdingRadiusNm }: Flight): LonLat[] =>
  circleLine(destination(arrival, arrival.heading + 90, holdingRadiusNm), holdingRadiusNm);

export const averageDistanceNm = (center: LonLat, points: readonly LonLat[]): number =>
  points.reduce((sum, point) => sum + distanceNm(center, point), 0) / points.length;
