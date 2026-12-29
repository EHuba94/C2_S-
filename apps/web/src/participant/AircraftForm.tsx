import {
  AIRCRAFT_TYPES,
  FIELD_NAMES,
  fieldToText,
  isNumberField,
  parseFieldText,
  type AircraftFields,
  type FieldName,
  type FieldValue,
} from '@c2/core';
import { useState } from 'react';
import { FIELD_TITLES, FIELD_UNITS } from '../fieldTitles';
import { FloatingForm } from './FloatingForm';
import type { OpenForm } from './openForms';

type Texts = Partial<Record<FieldName, string>>;

/** Shows all seven fields of an aircraft. Only the permitted ones can be changed. */
export function AircraftForm({
  form,
  fields,
  editableFields,
  onEdit,
  onRaise,
  onClose,
}: {
  form: OpenForm;
  fields: AircraftFields;
  editableFields: readonly FieldName[];
  onEdit: (field: FieldName, value: FieldValue) => void;
  onRaise: () => void;
  onClose: () => void;
}) {
  /** What has been typed but not saved. */
  const [draft, setDraft] = useState<Texts>({});
  const [hints, setHints] = useState<Texts>({});

  const textOf = (name: FieldName) => draft[name] ?? fieldToText(fields[name]);
  const changed = FIELD_NAMES.filter((name) => textOf(name) !== fieldToText(fields[name]));

  const type = (name: FieldName, text: string) => {
    setDraft((current) => ({ ...current, [name]: text }));
    setHints((current) => ({ ...current, [name]: undefined }));
  };
  const save = () => {
    const parsed = changed.map((name) => ({ name, ...parseFieldText(name, textOf(name)) }));
    const problems = parsed.flatMap((item) => (item.ok ? [] : [[item.name, item.hint]]));
    if (problems.length > 0) return setHints(Object.fromEntries(problems));
    for (const item of parsed) if (item.ok) onEdit(item.name, item.value);
    setDraft({});
  };

  return (
    <FloatingForm
      form={form}
      title={fields.callsign}
      onRaise={onRaise}
      onClose={onClose}
      onSave={save}
    >
      <div className="rows">
        {FIELD_NAMES.map((name) => {
          const inputId = `${form.id}-${name}`;
          const editable = editableFields.includes(name);
          return (
            <div key={name} className="row" data-click={`aircraft_form_${name}`}>
              <label htmlFor={editable && name !== 'type' ? inputId : undefined}>
                {FIELD_TITLES[name]}
                {FIELD_UNITS[name] && <small> {FIELD_UNITS[name]}</small>}
              </label>
              {!editable ? (
                <span className="read-only">{fieldToText(fields[name]) || '–'}</span>
              ) : name === 'type' ? (
                // A drop-down list would open outside the page, where clicks cannot be counted.
                <div className="choices" role="group" aria-label={FIELD_TITLES.type}>
                  {AIRCRAFT_TYPES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={textOf('type') === option}
                      onClick={() => type('type', option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              ) : (
                <input
                  id={inputId}
                  value={textOf(name)}
                  inputMode={isNumberField(name) ? 'decimal' : 'text'}
                  aria-invalid={hints[name] !== undefined}
                  onChange={(event) => type(name, event.target.value)}
                />
              )}
              {hints[name] && (
                <p className="problem" role="alert">
                  {hints[name]}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {editableFields.length > 0 && (
        <footer>
          <button type="submit" disabled={changed.length === 0} data-click="aircraft_form_save">
            Save
          </button>
        </footer>
      )}
    </FloatingForm>
  );
}
