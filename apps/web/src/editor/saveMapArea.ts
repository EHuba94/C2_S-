import type { LngLatBounds } from 'maplibre-gl';
import { loadMapConfig } from '../map/createMap';
import { tilesIn, type Area, type Tile } from './tiles';

// Limits from OpenFreeMap's terms for one offline download, with some room to spare.
const MAX_TILES = 2900;
const MAX_BYTES = 48_000_000;
const PARALLEL_REQUESTS = 4;
const MAX_ZOOM = 12;
/** Extra space on each side, as a share of the visible area, for larger windows and panning. */
const MARGIN = 0.5;

const withMargin = (bounds: LngLatBounds): Area => {
  const lon = (bounds.getEast() - bounds.getWest()) * MARGIN;
  const lat = (bounds.getNorth() - bounds.getSouth()) * MARGIN;
  return {
    west: Math.max(-180, bounds.getWest() - lon),
    south: Math.max(-85, bounds.getSouth() - lat),
    east: Math.min(180, bounds.getEast() + lon),
    north: Math.min(85, bounds.getNorth() + lat),
  };
};

async function request(url: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(url, options);
  if (!response.ok)
    throw new Error(`${new URL(url, location.href).host} replied ${response.status}`);
  return response;
}

/**
 * Copies the visible area of the Clean map to this computer, in as much detail as the provider
 * allows for one download. Returns the name of the saved area.
 */
export async function saveMapArea(
  bounds: LngLatBounds,
  scenarioName: string,
  onProgress: (text: string) => void,
): Promise<string> {
  const area = withMargin(bounds);
  const { vectorTiles } = await loadMapConfig();
  const source = (await (await request(vectorTiles)).json()) as {
    tiles: string[];
    maxzoom: number;
    attribution?: string;
  };
  const template = source.tiles[0]!;
  const name = scenarioName.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40);
  const id = `${name}_${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}`;
  const base = `/api/maps/${encodeURIComponent(id)}`;

  let saved = 0;
  let bytes = 0;
  const copy = async ({ z, x, y }: Tile) => {
    const url = template
      .replace('{z}', String(z))
      .replace('{x}', String(x))
      .replace('{y}', String(y));
    const response = await request(url);
    const body = await response.arrayBuffer();
    await request(`${base}/${z}/${x}/${y}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/octet-stream' },
      body,
    });
    saved++;
    // The limit is about the download, which is usually compressed.
    bytes += Number(response.headers.get('content-length')) || body.byteLength;
    onProgress(`Saving: ${saved} tiles, ${(bytes / 1e6).toFixed(1)} MB`);
  };

  let bytesPerTile = 0;
  /** Copies one zoom level. Returns false if it would go over a limit. */
  const copyLevel = async (tiles: Tile[]): Promise<boolean> => {
    // Tiles get smaller with every level, to roughly 60% of the size.
    const expectedBytes = tiles.length * bytesPerTile * 0.6;
    if (saved + tiles.length > MAX_TILES || bytes + expectedBytes > MAX_BYTES) return false;
    const before = bytes;
    const queue = [...tiles];
    const worker = async () => {
      while (queue.length > 0 && bytes < MAX_BYTES) await copy(queue.shift()!);
    };
    await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));
    bytesPerTile = (bytes - before) / tiles.length;
    return queue.length === 0;
  };

  let maxzoom = -1;
  for (let z = 0; z <= Math.min(source.maxzoom, MAX_ZOOM); z++) {
    if (!(await copyLevel(tilesIn(area, z)))) break;
    maxzoom = z;
  }
  await request(base, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      maxzoom,
      bounds: [area.west, area.south, area.east, area.north],
      attribution: source.attribution ?? '',
      source: template,
      savedAt: new Date().toISOString(),
    }),
  });
  return id;
}
