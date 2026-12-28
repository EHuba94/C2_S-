/** Spherical geometry. Angles are degrees, distances nautical miles, bearings clockwise from north. */

export interface LonLat {
  lon: number;
  lat: number;
}

const EARTH_RADIUS_NM = 3440.065;
const RAD = Math.PI / 180;

export const normalizeDegrees = (degrees: number): number => ((degrees % 360) + 360) % 360;

const normalizeLon = (lon: number): number => normalizeDegrees(lon + 180) - 180;

export function distanceNm(a: LonLat, b: LonLat): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Bearing at `from` along the great circle to `to`. */
export function bearing(from: LonLat, to: LonLat): number {
  const lat1 = from.lat * RAD;
  const lat2 = to.lat * RAD;
  const dLon = (to.lon - from.lon) * RAD;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return normalizeDegrees(Math.atan2(y, x) / RAD);
}

export function destination(from: LonLat, bearingDeg: number, nm: number): LonLat {
  const angle = nm / EARTH_RADIUS_NM;
  const lat1 = from.lat * RAD;
  const course = bearingDeg * RAD;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angle) + Math.cos(lat1) * Math.sin(angle) * Math.cos(course),
  );
  const dLon = Math.atan2(
    Math.sin(course) * Math.sin(angle) * Math.cos(lat1),
    Math.cos(angle) - Math.sin(lat1) * Math.sin(lat2),
  );
  return { lon: normalizeLon(from.lon + dLon / RAD), lat: lat2 / RAD };
}
