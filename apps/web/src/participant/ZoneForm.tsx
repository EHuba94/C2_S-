import type { Zone } from '@c2/core';
import { useState } from 'react';
import { FloatingForm } from './FloatingForm';
import type { OpenForm } from './openForms';

/** Not close to the color of the aircraft, so that zones and aircraft stay distinct. */
const COLORS: Record<string, string> = {
  '#ffb000': 'Amber',
  '#ff5c5c': 'Red',
  '#4cd07d': 'Green',
  '#b48cff': 'Violet',
  '#ff8ad8': 'Pink',
  '#e6edf5': 'White',
};

export function ZoneForm({
  form,
  zone,
  onEdit,
  onDelete,
  onRaise,
  onClose,
}: {
  form: OpenForm;
  zone: Zone;
  onEdit: (change: Pick<Zone, 'name' | 'color'>) => void;
  onDelete: () => void;
  onRaise: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(zone.name);
  const [color, setColor] = useState(zone.color);
  const colors = [...new Set([zone.color.toLowerCase(), ...Object.keys(COLORS)])];
  const trimmed = name.trim();
  const changed = trimmed !== zone.name || color !== zone.color;
  return (
    <FloatingForm
      form={form}
      title={zone.name}
      onRaise={onRaise}
      onClose={onClose}
      onSave={() => {
        if (trimmed && changed) onEdit({ name: trimmed, color });
      }}
    >
      <div className="rows">
        <div className="row" data-click="zone_form_name">
          <label htmlFor={`${form.id}-name`}>Name</label>
          <input
            id={`${form.id}-name`}
            value={name}
            maxLength={60}
            autoFocus
            onFocus={(event) => event.target.select()}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="row" data-click="zone_form_color">
          <span>Color</span>
          <div className="choices" role="group" aria-label="Color">
            {colors.map((option) => (
              <button
                key={option}
                type="button"
                className="color"
                aria-label={COLORS[option] ?? 'Current color'}
                aria-pressed={option === color.toLowerCase()}
                style={{ background: option }}
                onClick={() => setColor(option)}
              />
            ))}
          </div>
        </div>
      </div>
      <p className="hint">Drag the zone to move it, or drag a dot to change its shape.</p>
      <footer>
        <button type="button" data-click="zone_form_delete" onClick={onDelete}>
          Delete zone
        </button>
        <button type="submit" disabled={!trimmed || !changed} data-click="zone_form_save">
          Save
        </button>
      </footer>
    </FloatingForm>
  );
}
