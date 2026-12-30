import {
  addAircraft,
  AIRCRAFT_TYPES,
  distanceNm,
  duplicateAircraft,
  removeAircraft,
  updateAircraft,
  type Aircraft,
  type AircraftFields,
  type AircraftType,
  type LonLat,
  type Scenario,
} from '@c2/core';
import type { ReactNode } from 'react';
import { formatTime } from '../formatTime';
import { Field, NumberField, OptionalNumberField, TextField } from './inputs';
import type { PanelProps } from './main';

export function AircraftPanel({
  scenario,
  change,
  selection,
  select,
  tool,
  setTool,
  map,
}: PanelProps) {
  const selected =
    selection?.kind === 'aircraft'
      ? scenario.aircraft.find(({ id }) => id === selection.id)
      : undefined;
  const add = () => {
    const id = crypto.randomUUID();
    change((current) => addAircraft(current, id));
    select({ kind: 'aircraft', id });
    setTool('waypoints');
  };
  const duplicate = ({ id }: Aircraft) => {
    const copyId = crypto.randomUUID();
    const shift = map!.copyShift();
    change((current) => duplicateAircraft(current, id, copyId, shift));
    select({ kind: 'aircraft', id: copyId });
  };

  return (
    <>
      <div className="controls">
        <button onClick={add}>Add aircraft</button>
        <button disabled={!selected || !map} onClick={() => duplicate(selected!)}>
          Duplicate
        </button>
        <button
          disabled={!selected}
          onClick={() => {
            change((current) => removeAircraft(current, selected!.id));
            select(null);
          }}
        >
          Delete
        </button>
      </div>
      <ul className="items" aria-label="Aircraft">
        {scenario.aircraft.map(({ id, fields, route }) => (
          <li key={id}>
            <button
              aria-pressed={id === selected?.id}
              onClick={() => {
                select({ kind: 'aircraft', id });
                map?.bringIntoView(route);
              }}
            >
              {fields.callsign || 'No callsign'}
              <small>{route.length < 2 ? 'Needs waypoints' : fields.type}</small>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <AircraftForm
          key={selected.id}
          aircraft={selected}
          update={(changes) => change((current) => updateAircraft(current, selected.id, changes))}
          placing={tool === 'waypoints'}
          setPlacing={(placing) => setTool(placing ? 'waypoints' : 'select')}
          speedOnMap={
            <SpeedOnMap speed={selected.fields.speed} multiplier={scenario.movementSpeedup} />
          }
          routeSummary={<RouteSummary aircraft={selected} scenario={scenario} />}
        />
      )}
    </>
  );
}

const formatNm = (nm: number) => `${nm < 100 ? nm.toFixed(1) : Math.round(nm)} NM`;

/** Explains what the speed and the multiplier together do on the map. */
function SpeedOnMap({ speed, multiplier }: { speed: number; multiplier: number }) {
  if (!(speed > 0 && multiplier > 0)) return null;
  return (
    <p className="hint" aria-label="Speed on the map">
      {multiplier === 1
        ? `Moves on the map at its true speed, ${speed} kt.`
        : `Moves on the map at ${speed} × ${multiplier} = ${Math.round(speed * multiplier)} kt. The label still shows ${speed} kt.`}
    </p>
  );
}

/** The length of the route, and when the aircraft reaches its last waypoint during a run. */
function RouteSummary({ aircraft, scenario }: { aircraft: Aircraft; scenario: Scenario }) {
  const { route, fields } = aircraft;
  const { movementSpeedup, durationSeconds } = scenario;
  const lengthNm = legLengths(route).reduce((total, leg) => total + leg, 0);
  if (!(lengthNm > 0)) return null;
  const seconds = Math.round((lengthNm / (fields.speed * movementSpeedup)) * 3600);
  const knowsArrival = fields.speed > 0 && movementSpeedup > 0;
  return (
    <p aria-label="Route length">
      {formatNm(lengthNm)}
      {knowsArrival && `, arrives at ${formatTime(seconds)}`}
      {knowsArrival &&
        seconds > durationSeconds &&
        `, after the run has ended (${formatTime(durationSeconds)})`}
    </p>
  );
}

const legLengths = (route: readonly LonLat[]) =>
  route.slice(1).map((point, index) => distanceNm(route[index]!, point));

function AircraftForm({
  aircraft: { fields, route, holdingRadiusNm },
  update,
  placing,
  setPlacing,
  speedOnMap,
  routeSummary,
}: {
  aircraft: Aircraft;
  update: (changes: (aircraft: Aircraft) => Partial<Aircraft>) => void;
  placing: boolean;
  setPlacing: (placing: boolean) => void;
  speedOnMap: ReactNode;
  routeSummary: ReactNode;
}) {
  const setField = (changes: Partial<AircraftFields>) =>
    update((current) => ({ fields: { ...current.fields, ...changes } }));
  const setRoute = (changes: (route: LonLat[]) => LonLat[]) =>
    update((current) => ({ route: changes(current.route) }));
  const setPoint = (index: number, changes: Partial<LonLat>) =>
    setRoute((points) => points.map((p, i) => (i === index ? { ...p, ...changes } : p)));
  const insertAfter = (index: number) =>
    setRoute((points) => {
      const from = points[index]!;
      const to = points[index + 1]!;
      const middle = { lon: (from.lon + to.lon) / 2, lat: (from.lat + to.lat) / 2 };
      return points.toSpliced(index + 1, 0, middle);
    });

  const legs = legLengths(route);

  return (
    <section>
      <div className="grid">
        <TextField
          label="Callsign"
          value={fields.callsign}
          onChange={(callsign) => setField({ callsign })}
        />
        <Field label="Type">
          <select
            value={fields.type}
            onChange={(event) => setField({ type: event.target.value as AircraftType })}
          >
            {AIRCRAFT_TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </Field>
        <NumberField
          label="Speed (kt)"
          value={fields.speed}
          onChange={(speed) => setField({ speed })}
        />
        <NumberField
          label="Altitude (ft)"
          value={fields.altitude}
          onChange={(altitude) => setField({ altitude })}
        />
        <OptionalNumberField
          label="Target altitude (ft)"
          value={fields.targetAltitude}
          onChange={(targetAltitude) => setField({ targetAltitude })}
        />
        <TextField
          label="Destination"
          value={fields.destination}
          onChange={(destination) => setField({ destination })}
          placeholder="Optional"
        />
        <TextField
          label="ETA"
          value={fields.eta}
          onChange={(eta) => setField({ eta })}
          placeholder="Optional"
        />
        <NumberField
          label="Holding radius (NM)"
          value={holdingRadiusNm}
          onChange={(radius) => update(() => ({ holdingRadiusNm: radius }))}
          step="any"
        />
      </div>
      {speedOnMap}
      <h3>Route</h3>
      {routeSummary}
      <div className="controls">
        <button aria-pressed={placing} onClick={() => setPlacing(!placing)}>
          {placing ? 'Finish route' : 'Add waypoints'}
        </button>
      </div>
      <p className="hint">
        {placing
          ? 'Click the map to add waypoints in order. The aircraft circles after the last one.'
          : 'Drag a number to move one waypoint, or drag the line to move the whole route.'}
      </p>
      <ol className="waypoints" aria-label="Waypoints">
        {route.map((point, index) => (
          <li key={index}>
            {index > 0 && legs[index - 1]! >= 0 && (
              <span className="hint">
                {formatNm(legs[index - 1]!)} from waypoint {index}
              </span>
            )}
            <NumberField
              label="Latitude"
              value={point.lat}
              onChange={(lat) => setPoint(index, { lat })}
              step="any"
            />
            <NumberField
              label="Longitude"
              value={point.lon}
              onChange={(lon) => setPoint(index, { lon })}
              step="any"
            />
            <button
              title="Insert a waypoint after this one"
              aria-label={`Insert after waypoint ${index + 1}`}
              disabled={index === route.length - 1}
              onClick={() => insertAfter(index)}
            >
              +
            </button>
            <button
              title="Delete this waypoint"
              aria-label={`Delete waypoint ${index + 1}`}
              onClick={() => setRoute((points) => points.toSpliced(index, 1))}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
