import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { mapStyles, type MapConfig, type MapStyleName } from './styles';

maplibregl.setWorkerUrl(new URL(workerUrl, location.href).href);

export async function createMap(
  container: HTMLElement,
  styleName: MapStyleName,
): Promise<maplibregl.Map> {
  const response = await fetch('/api/map-config');
  if (!response.ok) throw new Error(`Map settings could not be loaded (${response.status})`);
  const config = (await response.json()) as MapConfig;
  const map = new maplibregl.Map({
    container,
    style: mapStyles[styleName](config),
    center: config.center,
    zoom: config.zoom,
    dragRotate: false,
    pitchWithRotate: false,
    // Tile providers require their credit to stay visible, so it is never collapsed.
    attributionControl: { compact: false },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  await map.once('load');
  return map;
}

/** Style from the page address (`?style=blank`), so tests can avoid loading real tiles. */
export function styleFromUrl(): MapStyleName {
  const name = new URLSearchParams(location.search).get('style');
  return name !== null && name in mapStyles ? (name as MapStyleName) : 'clean';
}
