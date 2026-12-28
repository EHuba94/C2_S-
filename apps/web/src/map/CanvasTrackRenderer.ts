import type { Map as MapLibreMap } from 'maplibre-gl';
import { ICON_PATHS } from './icons';
import type { TrackRenderer, TrackView } from './TrackRenderer';

/** Aircraft painted on one canvas over the map. */
export class CanvasTrackRenderer implements TrackRenderer {
  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d')!;
  private readonly paths = Object.fromEntries(
    Object.entries(ICON_PATHS).map(([type, d]) => [type, new Path2D(d)]),
  );

  constructor(private readonly map: MapLibreMap) {
    this.canvas.className = 'track-overlay';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    map.getCanvasContainer().append(this.canvas);
  }

  render(tracks: readonly TrackView[]): void {
    const { context: ctx, canvas } = this;
    const ratio = window.devicePixelRatio;
    const { clientWidth, clientHeight } = this.map.getContainer();
    const width = Math.round(clientWidth * ratio);
    const height = Math.round(clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, clientWidth, clientHeight);
    ctx.font = '11px ui-monospace, Consolas, monospace';
    ctx.textBaseline = 'top';
    for (const track of tracks) {
      if (track.hidden) continue;
      const { x, y } = this.map.project([track.lon, track.lat]);
      ctx.fillStyle = track.color;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((track.heading * Math.PI) / 180);
      ctx.translate(-12, -12);
      ctx.fill(this.paths[track.type]!);
      ctx.restore();
      track.label.split('\n').forEach((line, i) => ctx.fillText(line, x + 16, y - 8 + i * 14));
    }
  }

  destroy(): void {
    this.canvas.remove();
  }
}
