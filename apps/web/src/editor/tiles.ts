export interface Tile {
  z: number;
  x: number;
  y: number;
}

export interface Area {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** All tiles of one zoom level that touch the area. */
export function tilesIn({ west, south, east, north }: Area, z: number): Tile[] {
  const count = 2 ** z;
  const clamp = (value: number) => Math.min(count - 1, Math.max(0, Math.floor(value)));
  const column = (lon: number) => clamp(((lon + 180) / 360) * count);
  const row = (lat: number) =>
    clamp(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * count);
  const tiles: Tile[] = [];
  for (let x = column(west); x <= column(east); x++) {
    for (let y = row(north); y <= row(south); y++) tiles.push({ z, x, y });
  }
  return tiles;
}
