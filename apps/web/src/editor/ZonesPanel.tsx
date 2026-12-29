import { removeZone, updateZone, zoneOutline } from '@c2/core';
import type { ZoneTool } from '../map/ZoneEditor';
import { Field, TextField } from './inputs';
import type { PanelProps } from './main';

export const ZONE_TOOLS: Record<ZoneTool, { name: string; icon: string; hint: string }> = {
  rectangle: { name: 'Rectangle', icon: '▭', hint: 'Drag from one corner to the opposite corner.' },
  circle: { name: 'Circle', icon: '◯', hint: 'Drag from the center outward.' },
  freehand: { name: 'Freehand', icon: '✎', hint: 'Hold the mouse button and draw the outline.' },
};

export function ZonesPanel({
  scenario,
  change,
  selection,
  select,
  tool,
  setTool,
  map,
}: PanelProps) {
  const selected =
    selection?.kind === 'zone' ? scenario.zones.find(({ id }) => id === selection.id) : undefined;

  return (
    <>
      <h3>Draw a new zone</h3>
      <div className="controls">
        {(Object.keys(ZONE_TOOLS) as ZoneTool[]).map((name) => (
          <button
            key={name}
            aria-pressed={tool === name}
            onClick={() => {
              select(null);
              setTool(tool === name ? 'select' : name);
            }}
          >
            <span aria-hidden="true">{ZONE_TOOLS[name].icon} </span>
            {ZONE_TOOLS[name].name}
          </button>
        ))}
      </div>
      <h3>Zones</h3>
      {scenario.zones.length === 0 && <p className="hint">No zones yet.</p>}
      <ul className="items" aria-label="Zones">
        {scenario.zones.map(({ id, name, color, shape }) => (
          <li key={id}>
            <button
              aria-pressed={id === selected?.id}
              onClick={() => {
                select({ kind: 'zone', id });
                map?.bringIntoView(zoneOutline(shape));
              }}
            >
              <span>
                <i className="swatch" style={{ background: color }} /> {name || 'No name'}
              </span>
              <small>{shape.kind === 'polygon' ? 'freehand' : shape.kind}</small>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <section key={selected.id}>
          <div className="grid">
            <TextField
              startTyping
              label="Zone name"
              value={selected.name}
              onChange={(name) => change((current) => updateZone(current, selected.id, { name }))}
            />
            <Field label="Color">
              <input
                type="color"
                value={selected.color}
                onChange={(event) => {
                  const color = event.target.value;
                  change((current) => updateZone(current, selected.id, { color }));
                }}
              />
            </Field>
          </div>
          <p className="hint">
            On the map, drag the zone to move it, or drag one of its dots to change its shape.
          </p>
          <div className="controls">
            <button
              onClick={() => {
                change((current) => removeZone(current, selected.id));
                select(null);
              }}
            >
              Delete zone
            </button>
          </div>
        </section>
      )}
    </>
  );
}
