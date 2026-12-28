import type { Map as MapLibreMap } from 'maplibre-gl';
import { CanvasTrackRenderer } from '../map/CanvasTrackRenderer';
import { SvgTrackRenderer } from '../map/SvgTrackRenderer';
import { createScene, sceneAt } from './scene';
import { summarize, type FrameStats } from './stats';

export const RENDERERS = { SVG: SvgTrackRenderer, Canvas: CanvasTrackRenderer };
export type RendererName = keyof typeof RENDERERS;

const WARM_UP_MS = 1000;

/** Draws the scene for `seconds` and measures the time between frames. */
export function measure(
  map: MapLibreMap,
  name: RendererName,
  count: number,
  color: string,
  seconds: number,
): Promise<FrameStats> {
  const bounds = map.getBounds();
  const scene = createScene(
    count,
    {
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    },
    color,
  );
  const renderer = new RENDERERS[name](map);
  const intervals: number[] = [];
  const work: number[] = [];
  return new Promise<FrameStats>((resolve, reject) => {
    let start: number | undefined;
    let previous = 0;
    const frame = (now: number) => {
      if (document.hidden) return reject(new Error('The window was hidden during the test'));
      start ??= now;
      const elapsed = now - start;
      const before = performance.now();
      renderer.render(sceneAt(scene, elapsed / 1000));
      if (elapsed > WARM_UP_MS) {
        intervals.push(now - previous);
        work.push(performance.now() - before);
      }
      previous = now;
      if (elapsed < WARM_UP_MS + seconds * 1000) requestAnimationFrame(frame);
      else resolve(summarize(intervals, work));
    };
    requestAnimationFrame(frame);
  }).finally(() => renderer.destroy());
}
