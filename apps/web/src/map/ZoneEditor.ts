import { shapeFromOutline, zoneOutline, type LonLat, type Zone, type ZoneShape } from '@c2/core';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  TerraDraw,
  TerraDrawCircleMode,
  TerraDrawFreehandMode,
  TerraDrawRectangleMode,
  TerraDrawSelectMode,
  type GeoJSONStoreFeatures,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';

export type ZoneTool = 'freehand' | 'circle' | 'rectangle';

const KIND_OF_TOOL: Record<ZoneTool, ZoneShape['kind']> = {
  freehand: 'polygon',
  circle: 'circle',
  rectangle: 'rectangle',
};
const TOOL_OF_KIND: Record<ZoneShape['kind'], ZoneTool> = {
  polygon: 'freehand',
  circle: 'circle',
  rectangle: 'rectangle',
};
const DEFAULT_COLOR = '#ffb000';
/** Six decimals are about 10 cm on the ground, and are accepted by the drawing library. */
const round = (degrees: number) => Math.round(degrees * 1e6) / 1e6;

const zoneColor = (feature: GeoJSONStoreFeatures) =>
  (feature.properties.color ?? DEFAULT_COLOR) as `#${string}`;

/** Drag out a shape, or click where it starts and again where it ends. */
const drawInteraction = 'click-move-or-drag';

const zoneStyle = {
  fillColor: zoneColor,
  fillOpacity: 0.2,
  outlineColor: zoneColor,
  outlineWidth: 2,
};
const selectedStyle = {
  selectedPolygonColor: zoneColor,
  selectedPolygonFillOpacity: 0.35,
  selectedPolygonOutlineColor: zoneColor,
  selectedPolygonOutlineWidth: 3,
};

const readShape = (feature: GeoJSONStoreFeatures): ZoneShape => {
  const [ring] = feature.geometry.coordinates as [number, number][][];
  const outline = ring!.map(([lon, lat]): LonLat => ({ lon: round(lon), lat: round(lat) }));
  return shapeFromOutline(KIND_OF_TOOL[feature.properties.mode as ZoneTool], outline);
};

const toGeometry = (shape: ZoneShape) => ({
  type: 'Polygon' as const,
  coordinates: [zoneOutline(shape).map(({ lon, lat }) => [round(lon), round(lat)])],
});

const toFeature = ({ id, color, shape }: Zone): GeoJSONStoreFeatures => ({
  id,
  type: 'Feature',
  geometry: toGeometry(shape),
  properties: { mode: TOOL_OF_KIND[shape.kind], color },
});

/**
 * Shows zones on the map and lets the user draw and reshape them. The caller owns the list of
 * zones: it receives every change, and passes the current list to `sync`.
 */
export class ZoneEditor {
  private readonly draw: TerraDraw;
  private readonly shown = new Set<string>();
  private selectedId: string | null = null;
  private tool: ZoneTool | null = null;

  /** False when the map is locked. Drawing must then not unlock it. */
  private readonly canPan: boolean;

  constructor(
    private readonly map: MapLibreMap,
    on: {
      drawn: (id: string, shape: ZoneShape) => void;
      reshaped: (id: string, shape: ZoneShape) => void;
    },
  ) {
    const reshape = { feature: { draggable: true, coordinates: { draggable: true } } };
    this.canPan = map.dragPan.isEnabled();
    const adapter = new TerraDrawMapLibreGLAdapter({ map });
    if (!this.canPan) adapter.setDoubleClickToZoom = () => {};
    this.draw = new TerraDraw({
      adapter,
      idStrategy: {
        isValidId: (id) => typeof id === 'string' && id !== '',
        getId: () => crypto.randomUUID(),
      },
      modes: [
        new TerraDrawFreehandMode({ styles: zoneStyle, drawInteraction }),
        new TerraDrawCircleMode({ styles: zoneStyle, drawInteraction }),
        new TerraDrawRectangleMode({ styles: zoneStyle, drawInteraction }),
        new TerraDrawSelectMode({
          styles: {
            ...selectedStyle,
            selectionPointWidth: (point) => (this.showsHandle(point) ? 6 : 0),
            selectionPointOutlineWidth: (point) => (this.showsHandle(point) ? 2 : 0),
          },
          // Selection and deletion are decided by the caller.
          allowManualSelection: false,
          allowManualDeselection: false,
          keyEvents: null,
          flags: {
            freehand: reshape,
            circle: { feature: { draggable: true, coordinates: { resizable: 'center-fixed' } } },
            rectangle: {
              feature: { draggable: true, coordinates: { resizable: 'opposite-fixed' } },
            },
          },
        }),
      ],
    });
    this.draw.start();
    this.draw.on('finish', (featureId, { action }) => {
      const id = String(featureId);
      const shape = readShape(this.draw.getSnapshotFeature(featureId)!);
      if (action !== 'draw') return on.reshaped(id, shape);
      this.shown.add(id);
      if (shape.kind === 'polygon') this.draw.updateFeatureGeometry(id, toGeometry(shape));
      on.drawn(id, shape);
    });
  }

  /** Shows exactly these zones, with one of them selected or one drawing tool active. */
  sync(zones: readonly Zone[], selectedId: string | null, tool: ZoneTool | null): void {
    const removed = [...this.shown].filter((id) => !zones.some((zone) => zone.id === id));
    if (removed.includes(this.selectedId ?? '')) this.deselect();
    if (removed.length > 0) this.draw.removeFeatures(removed);
    for (const id of removed) this.shown.delete(id);

    for (const zone of zones) {
      if (!this.shown.has(zone.id)) {
        const [added] = this.draw.addFeatures([toFeature(zone)]);
        if (!added?.valid) console.error(`Zone "${zone.name}" cannot be shown: ${added?.reason}`);
        else this.shown.add(zone.id);
      } else if (this.draw.getSnapshotFeature(zone.id)?.properties.color !== zone.color) {
        this.draw.updateFeatureProperties(zone.id, { color: zone.color });
      }
    }

    if (tool !== this.tool || selectedId !== this.selectedId) {
      this.deselect();
      // Drawing stops the map from panning, and canceling halfway would leave it that way.
      if (this.tool && this.canPan) this.map.dragPan.enable();
      this.tool = tool;
      if (tool) this.draw.setMode(tool);
      else if (selectedId !== null && this.shown.has(selectedId)) {
        this.draw.setMode('select');
        this.draw.selectFeature(selectedId);
        this.selectedId = selectedId;
      } else this.draw.setMode('static');
    }
  }

  /** The topmost zone at a place on the map. */
  zoneAt(point: { lng: number; lat: number }): string | null {
    const ids = this.draw
      .getFeaturesAtLngLat(point)
      .map(({ id }) => String(id))
      .filter((id) => this.shown.has(id));
    return ids.at(-1) ?? null;
  }

  destroy(): void {
    this.draw.stop();
  }

  /** A circle has a point every few degrees. Four visible ones are enough to resize it. */
  private showsHandle({ properties }: GeoJSONStoreFeatures): boolean {
    const zone = this.draw.getSnapshotFeature(properties.selectionPointFeatureId as string);
    return zone?.properties.mode !== 'circle' || Number(properties.index) % 16 === 0;
  }

  private deselect(): void {
    if (this.selectedId !== null) this.draw.deselectFeature(this.selectedId);
    this.selectedId = null;
  }
}
