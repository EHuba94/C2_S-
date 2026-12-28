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

export type ZoneShape = 'freehand' | 'circle' | 'rectangle';
export type ZoneTool = ZoneShape | 'select';

const DEFAULT_COLOR = '#ffb000';

const zoneColor = (feature: GeoJSONStoreFeatures) =>
  (feature.properties.color ?? DEFAULT_COLOR) as `#${string}`;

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

/** Draws and edits zones. A new zone is selected for editing as soon as it is finished. */
export class ZoneEditor {
  private readonly draw: TerraDraw;
  private selectedId: string | number | undefined;

  constructor(map: MapLibreMap, onChange: () => void, onToolChange: (tool: ZoneTool) => void) {
    this.draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawFreehandMode({ styles: zoneStyle }),
        new TerraDrawCircleMode({ styles: zoneStyle }),
        new TerraDrawRectangleMode({ styles: zoneStyle }),
        new TerraDrawSelectMode({
          styles: selectedStyle,
          flags: {
            freehand: { feature: { draggable: true, coordinates: { draggable: true } } },
            circle: { feature: { draggable: true, coordinates: { resizable: 'center-fixed' } } },
            rectangle: {
              feature: { draggable: true, coordinates: { resizable: 'opposite-fixed' } },
            },
          },
        }),
      ],
    });
    this.draw.start();
    this.draw.on('change', onChange);
    this.draw.on('select', (id) => (this.selectedId = id));
    this.draw.on('deselect', () => (this.selectedId = undefined));
    this.draw.on('finish', (id, { action }) => {
      if (action !== 'draw') return;
      this.setTool('select');
      onToolChange('select');
      this.draw.selectFeature(id);
    });
    this.setTool('select');
  }

  setTool(tool: ZoneTool): void {
    this.draw.setMode(tool);
  }

  setSelectedColor(color: string): void {
    if (this.selectedId !== undefined) {
      this.draw.updateFeatureProperties(this.selectedId, { color });
    }
  }

  deleteSelected(): void {
    const id = this.selectedId;
    if (id === undefined) return;
    this.draw.deselectFeature(id);
    this.draw.removeFeatures([id]);
  }

  /** Finished zones, without the drag handles that Terra Draw keeps alongside them. */
  zones(): GeoJSONStoreFeatures[] {
    return this.draw.getSnapshot().filter((f) => f.geometry.type === 'Polygon');
  }

  destroy(): void {
    this.draw.stop();
  }
}
