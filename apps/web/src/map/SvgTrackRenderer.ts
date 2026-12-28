import type { Map as MapLibreMap } from 'maplibre-gl';
import { ICON_PATHS } from './icons';
import type { TrackRenderer, TrackView } from './TrackRenderer';

interface Elements {
  root: HTMLDivElement;
  icon: SVGSVGElement;
  path: SVGPathElement;
  label: HTMLDivElement;
  drawn: Partial<TrackView>;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Aircraft as page elements placed over the map: one SVG icon and one text label each. */
export class SvgTrackRenderer implements TrackRenderer {
  private readonly overlay = document.createElement('div');
  private readonly elements = new Map<string, Elements>();

  constructor(
    private readonly map: MapLibreMap,
    private readonly onClick?: (id: string) => void,
  ) {
    this.overlay.className = 'track-overlay';
    map.getCanvasContainer().append(this.overlay);
  }

  render(tracks: readonly TrackView[]): void {
    const present = new Set<string>();
    for (const track of tracks) {
      present.add(track.id);
      const el = this.elements.get(track.id) ?? this.create(track.id);
      const { drawn } = el;
      if (drawn.hidden !== track.hidden) el.root.style.display = track.hidden ? 'none' : '';
      if (drawn.type !== track.type) el.path.setAttribute('d', ICON_PATHS[track.type]);
      if (drawn.label !== track.label) el.label.textContent = track.label;
      if (drawn.color !== track.color) el.root.style.color = track.color;
      if (!track.hidden) {
        const { x, y } = this.map.project([track.lon, track.lat]);
        el.root.style.transform = `translate(${x}px, ${y}px)`;
        el.icon.style.transform = `rotate(${track.heading}deg)`;
      }
      el.drawn = track;
    }
    for (const [id, el] of this.elements) {
      if (!present.has(id)) {
        el.root.remove();
        this.elements.delete(id);
      }
    }
  }

  destroy(): void {
    this.overlay.remove();
    this.elements.clear();
  }

  private create(id: string): Elements {
    const root = document.createElement('div');
    root.className = 'track';
    root.dataset.trackId = id;
    const icon = document.createElementNS(SVG, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(SVG, 'path');
    const label = document.createElement('div');
    label.className = 'track-label';
    icon.append(path);
    if (this.onClick) {
      icon.classList.add('clickable');
      icon.addEventListener('click', (event) => {
        // Otherwise the map behind the icon would treat it as a click on empty space.
        event.stopPropagation();
        this.onClick!(id);
      });
    }
    root.append(icon, label);
    this.overlay.append(root);
    const el: Elements = { root, icon, path, label, drawn: {} };
    this.elements.set(id, el);
    return el;
  }
}
