import { removeZone, updateZone, zoneOutline } from '@c2/core';
import type { ZoneTool } from '../map/ZoneEditor';
import { Field, TextField } from './inputs';
import type { PanelProps } from './main';

const TOOLS: Record<ZoneTool, { name: string; hint: string }> = {
  freehand: {
    name: 'Freehand',
    hint: 'Click to start, move the mouse along the outline, and click to finish.',
  },
  circle: { name: 'Circle', hint: 'Click the center, then click where the edge should be.' },
  rectangle: { name: 'Rectangle', hint: 'Click one corner, then click the opposite corner.' },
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
  const active = tool in TOOLS ? (tool as ZoneTool) : null;

  return (
    <>
      <div className="controls">
        {(Object.keys(TOOLS) as ZoneTool[]).map((name) => (
          <button
            key={name}
            aria-pressed={tool === name}
            onClick={() => {
              select(null);
              setTool(tool === name ? 'select' : name);
            }}
          >
            {TOOLS[name].name}
          </button>
        ))}
      </div>
      <p className="hint">
        {active
          ? TOOLS[active].hint
          : 'Choose a shape to add a zone. Select a zone to move it or drag its points.'}
      </p>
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
              <small>{shape.kind}</small>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <section>
          <div className="grid">
            <TextField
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
