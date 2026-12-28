import type { StyleSpecification } from 'maplibre-gl';

export type MapStyleName = 'clean' | 'standard' | 'blank';

/** Default aircraft color per map, chosen to stay readable on that map's background. */
export const TRACK_COLORS: Record<MapStyleName, string> = {
  clean: '#5cc8ff',
  standard: '#0b2a5b',
  blank: '#5cc8ff',
};

export interface MapConfig {
  center: [number, number];
  zoom: number;
  vectorTiles: string;
  rasterTiles: string;
}

const LAND = '#14243d';
const WATER = '#0a1424';
const BORDER = '#3d5a80';

/** Land, water and land borders only: no roads, names or places. */
const clean = (config: MapConfig): StyleSpecification => ({
  version: 8,
  sources: { map: { type: 'vector', url: config.vectorTiles } },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': LAND } },
    {
      id: 'water',
      type: 'fill',
      source: 'map',
      'source-layer': 'water',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: { 'fill-color': WATER },
    },
    {
      id: 'borders',
      type: 'line',
      source: 'map',
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': BORDER, 'line-width': 1 },
    },
  ],
});

const standard = (config: MapConfig): StyleSpecification => ({
  version: 8,
  sources: {
    map: {
      type: 'raster',
      tiles: [config.rasterTiles],
      tileSize: 256,
      maxzoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
  },
  layers: [{ id: 'map', type: 'raster', source: 'map' }],
});

/** No tiles at all. Used by automated tests, which must never load provider tiles. */
const blank = (): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'land', type: 'background', paint: { 'background-color': LAND } }],
});

export const mapStyles: Record<MapStyleName, (config: MapConfig) => StyleSpecification> = {
  clean,
  standard,
  blank,
};
