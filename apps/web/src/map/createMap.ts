import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { mapStyles, type MapConfig, type MapStyleName } from './styles';

maplibregl.setWorkerUrl(new URL(workerUrl, location.href).href);

export interface MapView {
  style: MapStyleName;
  center?: { lon: number; lat: number };
  zoom?: number;
  canMove?: boolean;
  /** Use this saved copy of the Clean map instead of the online one. */
  savedArea?: string;
  /** Never show places outside the saved area, where the sea would look like land. */
  stayInSavedArea?: boolean;
}

export async function loadMapConfig(): Promise<MapConfig> {
  const response = await fetch('/api/map-config');
  if (!response.ok) throw new Error(`Map settings could not be loaded (${response.status})`);
  return (await response.json()) as MapConfig;
}

/**
 * Creates a map. Tiles load afterwards, so aircraft can be drawn at once even if the tile
 * provider is slow or cannot be reached.
 */
export async function createMap(container: HTMLElement, view: MapView): Promise<maplibregl.Map> {
  const config = await loadMapConfig();
  let maxBounds: [number, number, number, number] | undefined;
  if (view.savedArea && view.style === 'clean') {
    config.vectorTiles = new URL(
      `/api/maps/${encodeURIComponent(view.savedArea)}`,
      location.href,
    ).href;
    if (view.stayInSavedArea) maxBounds = (await (await fetch(config.vectorTiles)).json()).bounds;
  }
  const map = new maplibregl.Map({
    container,
    style: mapStyles[view.style](config),
    center: view.center ?? config.center,
    zoom: view.zoom ?? config.zoom,
    maxBounds,
    interactive: view.canMove ?? true,
    dragRotate: false,
    pitchWithRotate: false,
    // Tile providers require their credit to stay visible, so it is never collapsed.
    attributionControl: { compact: false },
    locale: { 'ScaleControl.NauticalMiles': 'NM' },
  });
  map.addControl(new maplibregl.ScaleControl({ unit: 'nautical', maxWidth: 120 }), 'bottom-left');
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  return map;
}

/** Style from the page address (`?style=blank`), so tests can avoid loading real tiles. */
export function styleFromUrl(): MapStyleName | null {
  const name = new URLSearchParams(location.search).get('style');
  return name !== null && name in mapStyles ? (name as MapStyleName) : null;
}
