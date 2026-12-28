import { createFlight, formatLabel, positionAt, type ParticipantSession } from '@c2/core';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { TRACK_COLORS, type MapStyleName } from '../map/styles';
import { SvgTrackRenderer } from '../map/SvgTrackRenderer';
import type { SimulationClock } from './SimulationClock';

/** Draws the aircraft in every frame while a run is active. Returns a function that stops it. */
export function drawAircraft(
  map: MapLibreMap,
  session: ParticipantSession,
  style: MapStyleName,
  clock: SimulationClock,
): () => void {
  const renderer = new SvgTrackRenderer(map);
  const aircraft = session.aircraft.map((item) => ({
    flight: createFlight(item, session.movementSpeedup),
    view: {
      id: item.id,
      type: item.fields.type,
      label: formatLabel(item.fields, session.labelFields),
      color: TRACK_COLORS[style],
    },
  }));
  let request = 0;
  const frame = () => {
    const active = clock.status === 'running' || clock.status === 'paused';
    const seconds = clock.read();
    renderer.render(
      active
        ? aircraft.map(({ flight, view }) => ({ ...view, ...positionAt(flight, seconds) }))
        : [],
    );
    request = requestAnimationFrame(frame);
  };
  request = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(request);
    renderer.destroy();
  };
}
