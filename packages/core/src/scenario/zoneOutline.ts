import type { LonLat } from '../simulation/geo';
import { averageDistanceNm, circleLine } from '../simulation/path';
import type { Zone } from './zones';

export type ZoneShape = Zone['shape'];

/** The closed outline of a zone, counterclockwise for circles and rectangles. */
export function zoneOutline(shape: ZoneShape): LonLat[] {
  switch (shape.kind) {
    case 'polygon':
      return [...shape.corners, shape.corners[0]!];
    case 'circle':
      return circleLine(shape.center, shape.radiusNm);
    case 'rectangle': {
      const { southWest: sw, northEast: ne } = shape;
      return [sw, { lon: ne.lon, lat: sw.lat }, ne, { lon: sw.lon, lat: ne.lat }, sw];
    }
  }
}

/**
 * Freehand drawing starts with the same corner several times. Dragging it later would move only
 * one of them and leave a spike.
 */
const withoutRepeats = (corners: LonLat[]) =>
  corners.filter(({ lon, lat }, i) => {
    const previous = corners.at(i - 1)!;
    return lon !== previous.lon || lat !== previous.lat;
  });

/** Reads a zone back from a closed outline that was drawn or changed on the map. */
export function shapeFromOutline(kind: ZoneShape['kind'], outline: readonly LonLat[]): ZoneShape {
  const corners = outline.slice(0, -1);
  if (kind === 'polygon') return { kind, corners: withoutRepeats(corners) };
  const lons = corners.map(({ lon }) => lon);
  const lats = corners.map(({ lat }) => lat);
  const southWest = { lon: Math.min(...lons), lat: Math.min(...lats) };
  const northEast = { lon: Math.max(...lons), lat: Math.max(...lats) };
  if (kind === 'rectangle') return { kind, southWest, northEast };
  const center = {
    lon: (southWest.lon + northEast.lon) / 2,
    lat: (southWest.lat + northEast.lat) / 2,
  };
  return { kind, center, radiusNm: averageDistanceNm(center, corners) };
}
