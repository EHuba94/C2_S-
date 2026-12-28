import { FIELD_NAMES, type FieldName, type Scenario } from '@c2/core';
import { useState } from 'react';
import { Field, NumberField, TextField, Toggle } from './inputs';
import type { PanelProps } from './main';
import { saveMapArea } from './saveMapArea';

const FIELD_TITLES: Record<FieldName, string> = {
  callsign: 'Callsign',
  type: 'Type',
  speed: 'Speed',
  altitude: 'Altitude',
  targetAltitude: 'Target altitude',
  destination: 'Destination',
  eta: 'ETA',
};

export function SettingsPanel({ scenario, change, map, view }: PanelProps) {
  const set = (changes: Partial<Scenario>) => change((current) => ({ ...current, ...changes }));
  const setMap = (changes: Partial<Scenario['map']>) =>
    change((current) => ({ ...current, map: { ...current.map, ...changes } }));

  const fieldList = (title: string, key: 'labelFields' | 'editableFields') => (
    <fieldset className="columns">
      <legend>{title}</legend>
      {FIELD_NAMES.map((name) => (
        <Toggle
          key={name}
          label={FIELD_TITLES[name]}
          checked={scenario[key].includes(name)}
          onChange={(checked) =>
            change((current) => ({
              ...current,
              [key]: FIELD_NAMES.filter((field) =>
                field === name ? checked : current[key].includes(field),
              ),
            }))
          }
        />
      ))}
    </fieldset>
  );

  return (
    <>
      <TextField label="Scenario name" value={scenario.name} onChange={(name) => set({ name })} />
      <div className="grid">
        <NumberField
          label="Duration (seconds)"
          value={scenario.durationSeconds}
          onChange={(durationSeconds) => set({ durationSeconds })}
        />
        <NumberField
          label="Movement speedup"
          value={scenario.movementSpeedup}
          onChange={(movementSpeedup) => set({ movementSpeedup })}
          step="any"
        />
      </div>
      <p className="hint">
        Movement speedup makes aircraft move faster on the map than the speed on their label. Use 1
        for true speed.
      </p>
      {fieldList('Shown in the aircraft label', 'labelFields')}
      {fieldList('Participant can edit', 'editableFields')}
      <fieldset>
        <legend>Map</legend>
        <Field label="Map style">
          <select
            value={scenario.map.style}
            onChange={(event) => setMap({ style: event.target.value as 'clean' | 'standard' })}
          >
            <option value="clean">Clean (land, water and borders)</option>
            <option value="standard">Standard OpenStreetMap</option>
          </select>
        </Field>
        <Toggle
          label="Participant can pan and zoom"
          checked={scenario.map.participantCanMove}
          onChange={(participantCanMove) => setMap({ participantCanMove })}
        />
        <div className="controls">
          <button disabled={!map} onClick={() => setMap(map!.currentView())}>
            Start the run with this view
          </button>
        </div>
        <p className="hint">
          Starts at {scenario.map.center.lat.toFixed(2)}, {scenario.map.center.lon.toFixed(2)}, zoom{' '}
          {scenario.map.zoom}.
        </p>
        {scenario.map.style === 'clean' && (
          <SavedArea
            savedArea={scenario.map.savedArea}
            setSavedArea={(savedArea) =>
              setMap(savedArea ? { savedArea, ...map!.currentView() } : { savedArea })
            }
            download={(onProgress) => saveMapArea(view!.getBounds(), scenario.name, onProgress)}
            ready={view !== null}
          />
        )}
      </fieldset>
      {scenario.rules.length > 0 && (
        <p className="hint">
          This scenario has {scenario.rules.length} intervention rules. They are kept when you save,
          and can be edited here in a later version.
        </p>
      )}
    </>
  );
}

function SavedArea({
  savedArea,
  setSavedArea,
  download,
  ready,
}: {
  savedArea: string | undefined;
  setSavedArea: (savedArea: string | undefined) => void;
  download: (onProgress: (text: string) => void) => Promise<string>;
  ready: boolean;
}) {
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    setProgress('Starting…');
    download(setProgress)
      .then(
        (id) => {
          setSavedArea(id);
          setProgress('');
        },
        (error: Error) => setProgress(`The area was not saved: ${error.message}`),
      )
      .finally(() => setBusy(false));
  };
  return (
    <>
      <p className="hint">
        {savedArea
          ? `Uses the saved map "${savedArea}". It never changes, needs no internet, and the participant cannot leave it.`
          : 'Uses the online map, which can change over time. Save this area to show every participant the same map. The run then starts with this view.'}
      </p>
      <div className="controls">
        <button disabled={busy || !ready} onClick={run}>
          {savedArea ? 'Save this area again' : 'Save this area'}
        </button>
        {savedArea && (
          <button disabled={busy} onClick={() => setSavedArea(undefined)}>
            Use online map
          </button>
        )}
      </div>
      {progress && <p role="status">{progress}</p>}
    </>
  );
}
