import type { ZoneTool } from './ZoneEditor';

/** The drawing tools, as the researcher and the participant see them. */
export const ZONE_TOOLS: Record<ZoneTool, { name: string; hint: string }> = {
  rectangle: { name: 'Rectangle', hint: 'Drag from one corner to the opposite corner.' },
  circle: { name: 'Circle', hint: 'Drag from the center outward.' },
  freehand: { name: 'Freehand', hint: 'Hold the mouse button and draw the outline.' },
};

const ICONS: Record<ZoneTool, string> = {
  rectangle: 'M3 6h18v12H3z',
  circle: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  freehand: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',
};

export const ZoneToolIcon = ({ tool }: { tool: ZoneTool }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[tool]} />
  </svg>
);

/** Shown over the map while drawing. */
export const DrawingHint = ({ tool, onCancel }: { tool: ZoneTool; onCancel: () => void }) => (
  <div className="drawing" role="status" data-click="drawing_hint">
    <strong>{ZONE_TOOLS[tool].name}:</strong> {ZONE_TOOLS[tool].hint}
    <button data-click="drawing_cancel" onClick={onCancel}>
      Cancel
    </button>
  </div>
);
