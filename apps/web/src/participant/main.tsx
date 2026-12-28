import type { ParticipantMessage, ParticipantSession } from '@c2/core';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { connect } from '../connect';
import { createMap, styleFromUrl } from '../map/createMap';
import '../theme.css';
import { drawAircraft } from './drawAircraft';
import { SimulationClock } from './SimulationClock';

const clock = new SimulationClock();

function SessionMap({ session }: { session: ParticipantSession }) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: MapLibreMap | undefined;
    let stopDrawing: (() => void) | undefined;
    let cancelled = false;
    const style = styleFromUrl() ?? session.map.style;
    const { center, zoom, participantCanMove: canMove, savedArea } = session.map;
    createMap(container.current!, {
      style,
      center,
      zoom,
      canMove,
      savedArea,
      stayInSavedArea: true,
    }).then((created) => {
      if (cancelled) return created.remove();
      map = created;
      stopDrawing = drawAircraft(map, session, style, clock);
    }, console.error);
    return () => {
      cancelled = true;
      stopDrawing?.();
      map?.remove();
    };
  }, [session]);
  return <div className="workstation-map" ref={container} />;
}

function Workstation() {
  const [session, setSession] = useState<ParticipantSession | null>(null);

  useEffect(() => {
    const connection = connect<ParticipantMessage>('/ws/participant', (message) => {
      if (message.type === 'clock') return clock.sync(message.status, message.seconds);
      // After a short connection loss the same session arrives again; the map is then kept.
      setSession((current) => (current?.id === message.session?.id ? current : message.session));
    });
    return () => connection.close();
  }, []);

  // Nothing here may reveal the state of the experiment, including connection problems.
  return session && <SessionMap key={session.id} session={session} />;
}

createRoot(document.getElementById('root')!).render(<Workstation />);
