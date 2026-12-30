import {
  createFlight,
  formatLabel,
  positionAt,
  type LiveState,
  type ParticipantView,
  type ParticipantSession,
  type ZoneShape,
} from '@c2/core';
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { TRACK_COLORS, type MapStyleName } from '../map/styles';
import { SvgTrackRenderer } from '../map/SvgTrackRenderer';
import { ZoneEditor, type ZoneTool } from '../map/ZoneEditor';
import type { SimulationClock } from './SimulationClock';

export interface WorkstationView {
  /** Null before the start and after the end, when the map is empty. */
  live: LiveState | null;
  visuals: ParticipantView['visuals'];
  selectedZoneId: string | null;
  tool: ZoneTool | null;
}

export interface WorkstationEvents {
  openAircraft(id: string): void;
  openZone(id: string): void;
  zoneDrawn(id: string, shape: ZoneShape): void;
  zoneReshaped(id: string, shape: ZoneShape): void;
}

/** Draws aircraft in every frame and zones when they change, and reports clicks on them. */
export class WorkstationMap {
  private view: WorkstationView = { live: null, visuals: {}, selectedZoneId: null, tool: null };
  private zones: ZoneEditor | null = null;
  private readonly tracks: SvgTrackRenderer;
  /** Built from the scenario only, so edits by the participant cannot move an aircraft. */
  private readonly flights;
  private labels: { id: string; type: LiveState['fields'][string]['type']; label: string }[] = [];
  private drawingAtPress = false;
  private frame = 0;

  constructor(
    private readonly map: MapLibreMap,
    private readonly session: ParticipantSession,
    private readonly style: MapStyleName,
    private readonly clock: SimulationClock,
    private readonly events: WorkstationEvents,
  ) {
    this.tracks = new SvgTrackRenderer(map, (id) => events.openAircraft(id));
    this.flights = new Map(
      session.aircraft.map((item) => [item.id, createFlight(item, session.movementSpeedup)]),
    );
    map.on('mousedown', () => (this.drawingAtPress = this.view.tool !== null));
    map.on('click', (event) => this.handleClick(event));
    // Aircraft appear at once; zones are part of the map and have to wait for its style.
    map.once('style.load', () => {
      this.zones = new ZoneEditor(map, {
        drawn: (id, shape) => events.zoneDrawn(id, shape),
        reshaped: (id, shape) => events.zoneReshaped(id, shape),
      });
      this.drawZones();
    });
    const draw = () => {
      this.drawAircraft();
      this.frame = requestAnimationFrame(draw);
    };
    draw();
  }

  update(view: WorkstationView): void {
    if (view.live?.fields !== this.view.live?.fields) {
      this.labels = Object.entries(view.live?.fields ?? {}).map(([id, fields]) => ({
        id,
        type: fields.type,
        label: formatLabel(fields, this.session.labelFields),
      }));
    }
    this.view = view;
    this.map.getContainer().classList.toggle('placing', view.tool !== null);
    this.drawZones();
  }

  /** The zone under a position in the window. */
  zoneAt(clientX: number, clientY: number): string | null {
    const { left, top } = this.map.getContainer().getBoundingClientRect();
    return this.zones?.zoneAt(this.map.unproject([clientX - left, clientY - top])) ?? null;
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.tracks.destroy();
    this.zones?.destroy();
    this.zones = null;
  }

  private handleClick({ lngLat }: MapMouseEvent): void {
    // The click that finishes a drawing must not open the new zone a second time.
    if (this.drawingAtPress) return;
    const id = this.zones?.zoneAt(lngLat) ?? null;
    if (id !== null) this.events.openZone(id);
  }

  private drawAircraft(): void {
    const seconds = this.clock.read();
    this.tracks.render(
      this.labels.map((label) => ({
        ...label,
        ...positionAt(this.flights.get(label.id)!, seconds),
        color: this.view.visuals[label.id]?.color ?? TRACK_COLORS[this.style],
        hidden: this.view.visuals[label.id]?.hidden,
      })),
    );
  }

  private drawZones(): void {
    const { live, selectedZoneId, tool } = this.view;
    this.zones?.sync(live?.zones ?? [], selectedZoneId, tool);
  }
}
