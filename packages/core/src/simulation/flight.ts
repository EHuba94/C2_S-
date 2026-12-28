import type { Aircraft } from '../scenario/scenario';
import { bearing, destination, distanceNm, normalizeDegrees, type LonLat } from './geo';
import { holdingPoseAt, type Pose } from './holding';

interface Leg {
  from: LonLat;
  to: LonLat;
  lengthNm: number;
  /** Distance flown before this leg begins. */
  startNm: number;
}

/**
 * An aircraft's physical movement. It is built once from the saved scenario and holds no
 * participant data, so edits made during a run cannot change where an aircraft flies.
 */
export interface Flight {
  readonly legs: readonly Leg[];
  readonly speedKt: number;
  readonly holdingRadiusNm: number;
  readonly routeNm: number;
  /** Where and in which direction the aircraft reaches its last waypoint. */
  readonly arrival: Pose;
}

/** Heading on arrival at `to`, which can differ from the heading on departure over long legs. */
const arrivalHeading = (from: LonLat, to: LonLat) => normalizeDegrees(bearing(to, from) + 180);

export function createFlight({
  route,
  fields,
  holdingRadiusNm,
}: Pick<Aircraft, 'route' | 'fields' | 'holdingRadiusNm'>): Flight {
  const legs: Leg[] = [];
  let routeNm = 0;
  for (let i = 1; i < route.length; i++) {
    const from = route[i - 1]!;
    const to = route[i]!;
    const lengthNm = distanceNm(from, to);
    legs.push({ from, to, lengthNm, startNm: routeNm });
    routeNm += lengthNm;
  }
  const last = legs.at(-1);
  if (!last) throw new Error('A route needs at least two waypoints');
  return {
    legs,
    speedKt: fields.speed,
    holdingRadiusNm,
    routeNm,
    arrival: { ...last.to, heading: arrivalHeading(last.from, last.to) },
  };
}

/**
 * Where the aircraft is after `seconds` of simulation time. The result depends only on the
 * arguments, so every run and every window computes the same position.
 */
export function positionAt(flight: Flight, seconds: number): Pose {
  const flownNm = (flight.speedKt * Math.max(0, seconds)) / 3600;
  if (flownNm >= flight.routeNm) {
    const hours = (flownNm - flight.routeNm) / flight.speedKt;
    return holdingPoseAt(flight.arrival, flight.speedKt, flight.holdingRadiusNm, hours);
  }
  const { from, to, lengthNm, startNm } = flight.legs.findLast((leg) => leg.startNm <= flownNm)!;
  const legNm = flownNm - startNm;
  const point = destination(from, bearing(from, to), legNm);
  // Measure the heading against the farther end, because it is imprecise at short range.
  const heading = legNm < lengthNm / 2 ? bearing(point, to) : arrivalHeading(from, point);
  return { ...point, heading };
}
