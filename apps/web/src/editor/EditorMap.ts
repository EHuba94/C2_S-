import {
  aircraftSchema,
  createFlight,
  combineEffects,
  formatLabel,
  holdingLine,
  matches,
  moveRoute,
  positionAt,
  routeLine,
  type Aircraft,
  type Flight,
  type LonLat,
  type Rule,
  type Scenario,
  type ZoneShape,
} from '@c2/core';
import {
  LngLatBounds,
  Marker,
  type GeoJSONSource,
  type LngLat,
  type Map as MapLibreMap,
  type MapMouseEvent,
} from 'maplibre-gl';
import { TRACK_COLORS, type MapStyleName } from '../map/styles';
import { SvgTrackRenderer } from '../map/SvgTrackRenderer';
import { ZoneEditor, type ZoneTool } from '../map/ZoneEditor';

export type Selection = { kind: 'aircraft' | 'zone'; id: string } | null;
export type Tool = 'select' | 'waypoints' | ZoneTool;

export interface EditorView {
  scenario: Scenario;
  selection: Selection;
  tool: Tool;
  /** A rule whose effect is shown on the aircraft it applies to, or null. */
  shownRule: Rule | null;
}

export interface EditorEvents {
  select(selection: Selection): void;
  addWaypoint(aircraftId: string, point: LonLat): void;
  setRoute(aircraftId: string, route: LonLat[]): void;
  zoneDrawn(id: string, shape: ZoneShape): void;
  zoneReshaped(id: string, shape: ZoneShape): void;
}

const SELECTED_COLOR = '#ff7ac6';
/** The researcher still has to see which aircraft a rule hides. */
const HIDDEN_COLOR = '#5b6d85';
const ROUTE_HIT_LAYER = 'route-hit';

const toLonLat = (position: LngLat): LonLat => {
  const { lng, lat } = position.wrap();
  return { lon: Math.round(lng * 1e5) / 1e5, lat: Math.round(lat * 1e5) / 1e5 };
};

const lineFeature = (points: LonLat[], properties: Record<string, unknown>) => ({
  type: 'Feature' as const,
  properties,
  geometry: { type: 'LineString' as const, coordinates: points.map(({ lon, lat }) => [lon, lat]) },
});

/** Draws the scenario being edited and turns mouse actions into editing events. */
export class EditorMap {
  private view: EditorView | null = null;
  private previewSecond = 0;
  private readonly zones: ZoneEditor;
  private readonly tracks: SvgTrackRenderer;
  private markers: Marker[] = [];
  private destroyed = false;
  private toolAtPress: Tool = 'select';
  /** Building a flight for every aircraft on each mouse move would be wasteful. */
  private flights = new WeakMap<Aircraft, Flight | null>();
  private flightSpeedup = 0;

  /** The map's style must be ready. */
  constructor(
    private readonly map: MapLibreMap,
    private readonly style: MapStyleName,
    private readonly events: EditorEvents,
  ) {
    this.addRouteLayers();
    this.zones = new ZoneEditor(map, {
      drawn: (id, shape) => events.zoneDrawn(id, shape),
      reshaped: (id, shape) => events.zoneReshaped(id, shape),
    });
    this.tracks = new SvgTrackRenderer(map, (id) => events.select({ kind: 'aircraft', id }));
    map.on('mousedown', () => (this.toolAtPress = this.view?.tool ?? 'select'));
    map.on('click', (event) => this.handleClick(event));
    map.on('mousedown', ROUTE_HIT_LAYER, (event) => this.startRouteDrag(event));
    map.on('mousemove', ROUTE_HIT_LAYER, () => this.setCursor('move'));
    map.on('mouseleave', ROUTE_HIT_LAYER, () => this.setCursor(''));
    map.on('move', () => this.drawTracks());
  }

  update(view: EditorView): void {
    // After a change of map style, one more update can arrive for the map that was replaced.
    if (this.destroyed) return;
    const { scenario, selection, tool } = view;
    this.view = view;
    this.map.getContainer().classList.toggle('placing', tool !== 'select');
    this.setCursor('');
    this.zones.sync(
      scenario.zones,
      selection?.kind === 'zone' ? selection.id : null,
      tool === 'select' || tool === 'waypoints' ? null : tool,
    );
    this.drawRoutes();
    this.drawTracks();
    this.drawWaypoints();
  }

  /** Shows aircraft where they are at this moment of the run. */
  preview(second: number): void {
    if (this.destroyed) return;
    this.previewSecond = second;
    this.drawTracks();
  }

  /** Moves the map if part of these places is out of view. */
  bringIntoView(points: readonly LonLat[]): void {
    const bounds = this.map.getBounds();
    if (points.every(({ lon, lat }) => bounds.contains([lon, lat]))) return;
    const needed = new LngLatBounds();
    for (const { lon, lat } of points) needed.extend([lon, lat]);
    this.map.fitBounds(needed, { padding: 60, maxZoom: this.map.getZoom(), duration: 400 });
  }

  /** How far 30 pixels to the right and down is, for placing copies next to the original. */
  copyShift(): LonLat {
    const { clientWidth, clientHeight } = this.map.getContainer();
    const from = this.map.unproject([clientWidth / 2, clientHeight / 2]);
    const to = this.map.unproject([clientWidth / 2 + 30, clientHeight / 2 + 30]);
    return { lon: to.lng - from.lng, lat: to.lat - from.lat };
  }

  currentView(): { center: LonLat; zoom: number } {
    return {
      center: toLonLat(this.map.getCenter()),
      zoom: Math.round(this.map.getZoom() * 100) / 100,
    };
  }

  destroy(): void {
    this.destroyed = true;
    this.markers.forEach((marker) => marker.remove());
    this.tracks.destroy();
    this.zones.destroy();
  }

  private get selectedAircraft(): Aircraft | undefined {
    const { selection, scenario } = this.view!;
    return selection?.kind === 'aircraft'
      ? scenario.aircraft.find(({ id }) => id === selection.id)
      : undefined;
  }

  private setCursor(cursor: string): void {
    const placing = this.view !== null && this.view.tool !== 'select';
    this.map.getCanvas().style.cursor = placing ? 'crosshair' : cursor;
  }

  private handleClick({ lngLat }: MapMouseEvent): void {
    // The click that finishes a drawing has already changed the tool, so use the earlier one.
    if (this.toolAtPress === 'waypoints') {
      const aircraft = this.selectedAircraft;
      if (aircraft) this.events.addWaypoint(aircraft.id, toLonLat(lngLat));
    } else if (this.toolAtPress === 'select') {
      const id = this.zones.zoneAt(lngLat);
      this.events.select(id === null ? null : { kind: 'zone', id });
    }
  }

  /** Dragging the line of the selected aircraft moves its whole route. */
  private startRouteDrag(event: MapMouseEvent): void {
    const aircraft = this.selectedAircraft;
    if (!aircraft || this.view!.tool !== 'select') return;
    event.preventDefault();
    const { route } = aircraft;
    const move = ({ lngLat }: MapMouseEvent) =>
      this.events.setRoute(
        aircraft.id,
        moveRoute(route, {
          lon: lngLat.lng - event.lngLat.lng,
          lat: lngLat.lat - event.lngLat.lat,
        }),
      );
    this.map.on('mousemove', move);
    window.addEventListener('mouseup', () => this.map.off('mousemove', move), { once: true });
  }

  /** The aircraft's flight, or null while its route or values are incomplete. */
  private flightOf(aircraft: Aircraft): Flight | null {
    const { movementSpeedup } = this.view!.scenario;
    if (movementSpeedup !== this.flightSpeedup) {
      this.flights = new WeakMap();
      this.flightSpeedup = movementSpeedup;
    }
    let flight = this.flights.get(aircraft);
    if (flight === undefined) {
      const usable = aircraftSchema.safeParse(aircraft).success && movementSpeedup > 0;
      flight = usable ? createFlight(aircraft, movementSpeedup) : null;
      this.flights.set(aircraft, flight);
    }
    return flight;
  }

  private addRouteLayers(): void {
    this.map.addSource('routes', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
    const color = TRACK_COLORS[this.style];
    const selected = ['boolean', ['get', 'selected'], false] as const;
    this.map.addLayer({
      id: 'routes',
      type: 'line',
      source: 'routes',
      paint: {
        'line-color': ['case', [...selected], SELECTED_COLOR, color],
        'line-width': ['case', [...selected], 2, 1],
        'line-opacity': ['case', [...selected], 1, 0.5],
        'line-dasharray': [3, 2],
      },
    });
    this.map.addLayer({
      id: ROUTE_HIT_LAYER,
      type: 'line',
      source: 'routes',
      filter: [...selected],
      paint: { 'line-width': 14, 'line-opacity': 0 },
    });
  }

  private drawRoutes(): void {
    const selectedId = this.selectedAircraft?.id;
    const features = this.view!.scenario.aircraft.flatMap((aircraft) => {
      const flight = this.flightOf(aircraft);
      if (!flight) return [];
      const properties = { selected: aircraft.id === selectedId };
      return [
        lineFeature(routeLine(flight), properties),
        lineFeature(holdingLine(flight), properties),
      ];
    });
    void this.map
      .getSource<GeoJSONSource>('routes')!
      .setData({ type: 'FeatureCollection', features });
  }

  private ruleColor({ fields }: Aircraft): string | undefined {
    const rule = this.view!.shownRule;
    if (!rule || !matches(rule, fields)) return undefined;
    const { hidden, color } = combineEffects([rule]);
    return hidden ? HIDDEN_COLOR : color;
  }

  private drawTracks(): void {
    if (!this.view) return;
    const { scenario } = this.view;
    const selectedId = this.selectedAircraft?.id;
    this.tracks.render(
      scenario.aircraft.flatMap((aircraft) => {
        const flight = this.flightOf(aircraft);
        if (!flight) return [];
        return {
          ...positionAt(flight, this.previewSecond),
          id: aircraft.id,
          type: aircraft.fields.type,
          label: formatLabel(aircraft.fields, scenario.labelFields),
          color:
            aircraft.id === selectedId
              ? SELECTED_COLOR
              : (this.ruleColor(aircraft) ?? TRACK_COLORS[this.style]),
        };
      }),
    );
  }

  /** Numbered handles for the selected aircraft. Existing ones are kept, so a drag can go on. */
  private drawWaypoints(): void {
    const route = this.selectedAircraft?.route ?? [];
    this.markers.splice(route.length).forEach((marker) => marker.remove());
    route.forEach(({ lon, lat }, index) => {
      let marker = this.markers[index];
      if (!marker) {
        const element = document.createElement('div');
        element.className = 'waypoint';
        element.textContent = String(index + 1);
        marker = new Marker({ element, draggable: true }).setLngLat([lon, lat]).addTo(this.map);
        const created = marker;
        created.on('drag', () => {
          const aircraft = this.selectedAircraft;
          if (!aircraft) return;
          const moved = toLonLat(created.getLngLat());
          this.events.setRoute(
            aircraft.id,
            aircraft.route.map((point, i) => (i === index ? moved : point)),
          );
        });
        // A click on a handle must not reach the map, where it would add a point or deselect.
        element.addEventListener('click', (event) => event.stopPropagation());
        this.markers[index] = created;
      } else marker.setLngLat([lon, lat]);
    });
  }
}
