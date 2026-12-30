import {
  applyAction,
  createZone,
  type LiveState,
  type ParticipantAction,
  type ParticipantMessage,
  type ParticipantSession,
  type ParticipantView,
  type RunStatus,
} from '@c2/core';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { connect, type Connection } from '../connect';
import { createMap, styleFromUrl } from '../map/createMap';
import type { ZoneTool } from '../map/ZoneEditor';
import { DrawingHint } from '../map/zoneTools';
import '../theme.css';
import { AircraftForm } from './AircraftForm';
import { DownBar, SidePanel, UpBar } from './Bars';
import { captureClicks } from './clicks';
import { closeForm, openForm, raiseForm, type OpenForm } from './openForms';
import { SimulationClock } from './SimulationClock';
import { WorkstationMap } from './WorkstationMap';
import { ZoneForm } from './ZoneForm';

const clock = new SimulationClock();

/** The operator's screen for one loaded scenario. */
function Workstation({
  session,
  live,
  visuals,
  status,
  act,
  send,
}: {
  session: ParticipantSession;
  live: LiveState;
  visuals: ParticipantView['visuals'];
  status: RunStatus;
  /** Changes the state of the run. */
  act: (action: ParticipantAction) => void;
  /** Reports something that changes no state. */
  send: (action: ParticipantAction) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<WorkstationMap | null>(null);
  const [forms, setForms] = useState<OpenForm[]>([]);
  const [tool, setTool] = useState<ZoneTool | null>(null);
  const active = status === 'running' || status === 'paused';
  const openZoneId = forms.find(({ kind }) => kind === 'zone')?.id ?? null;

  const open = (kind: OpenForm['kind'], id: string) =>
    setForms((current) => openForm(current, kind, id));
  const close = (id: string) => setForms((current) => closeForm(current, id));
  const onZoneDrawn = useEffectEvent((id: string, shape: LiveState['zones'][number]['shape']) => {
    act({ type: 'add_zone', zone: createZone(live, id, shape) });
    setTool(null);
    open('zone', id);
  });
  const onZoneReshaped = useEffectEvent(
    (id: string, shape: LiveState['zones'][number]['shape']) => {
      const zone = live.zones.find((item) => item.id === id);
      if (zone) act({ type: 'edit_zone', zone: { ...zone, shape } });
    },
  );

  useEffect(() => {
    let created: MapLibreMap | undefined;
    let workstationMap: WorkstationMap | undefined;
    let cancelled = false;
    const style = styleFromUrl() ?? session.map.style;
    const { center, zoom, participantCanMove: canMove, savedArea } = session.map;
    const view = { style, center, zoom, canMove, savedArea, stayInSavedArea: true };
    createMap(container.current!, view).then((loaded) => {
      if (cancelled) return loaded.remove();
      created = loaded;
      workstationMap = new WorkstationMap(loaded, session, style, clock, {
        openAircraft: (id) => open('aircraft', id),
        openZone: (id) => open('zone', id),
        zoneDrawn: (id, shape) => onZoneDrawn(id, shape),
        zoneReshaped: (id, shape) => onZoneReshaped(id, shape),
      });
      setMap(workstationMap);
    }, console.error);
    return () => {
      cancelled = true;
      workstationMap?.destroy();
      created?.remove();
    };
  }, [session]);

  useEffect(() => {
    map?.update({ live: active ? live : null, visuals, selectedZoneId: openZoneId, tool });
  }, [map, live, visuals, active, openZoneId, tool]);

  useEffect(() => captureClicks((x, y) => map?.zoneAt(x, y) ?? null, send), [map, send]);

  useEffect(() => {
    if (tool === null) return;
    const cancel = (event: KeyboardEvent) => event.key === 'Escape' && setTool(null);
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [tool]);

  // Nothing is left over from a run that has ended, and a pause cancels an unfinished drawing.
  if (!active && forms.length > 0) setForms([]);
  // The form of a hidden aircraft closes, and stays closed when the aircraft comes back.
  if (forms.some(({ id }) => visuals[id]?.hidden)) {
    setForms(forms.filter(({ id }) => !visuals[id]?.hidden));
  }
  if (status !== 'running' && tool !== null) setTool(null);

  return (
    <div className="workstation" inert={status !== 'running'}>
      <UpBar />
      <SidePanel tool={tool} setTool={setTool} />
      <main className="map-area" data-click="map">
        <div className="workstation-map" ref={container} />
        <div className="forms">
          {forms.map((form) => {
            const { kind, id } = form;
            const common = {
              form,
              onRaise: () => setForms((current) => raiseForm(current, id)),
              onClose: () => close(id),
            };
            if (kind === 'aircraft') {
              const fields = live.fields[id];
              return (
                fields && (
                  <AircraftForm
                    key={id}
                    {...common}
                    fields={fields}
                    editableFields={session.editableFields}
                    onEdit={(field, value) =>
                      act({ type: 'edit_field', aircraftId: id, field, value })
                    }
                  />
                )
              );
            }
            const zone = live.zones.find((item) => item.id === id);
            return (
              zone && (
                <ZoneForm
                  key={id}
                  {...common}
                  zone={zone}
                  onEdit={(change) => act({ type: 'edit_zone', zone: { ...zone, ...change } })}
                  onDelete={() => {
                    act({ type: 'delete_zone', zoneId: id });
                    close(id);
                  }}
                />
              )
            );
          })}
        </div>
        {tool && <DrawingHint tool={tool} onCancel={() => setTool(null)} />}
        <button
          className="safety-alert"
          data-click="safety_alert"
          // Without focus, a key pressed later cannot send an alert by accident, and typing in a
          // form can go on.
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => send({ type: 'safety_alert' })}
        >
          Safety alert
        </button>
      </main>
      <DownBar />
    </div>
  );
}

function Participant() {
  const connection = useRef<Connection>(null);
  const [session, setSession] = useState<ParticipantSession | null>(null);
  const [view, setView] = useState<ParticipantView | null>(null);
  const [status, setStatus] = useState<RunStatus>('ready');

  useEffect(() => {
    const opened = connect<ParticipantMessage>('/ws/participant', (message) => {
      switch (message.type) {
        case 'session':
          // After a short connection loss the same session arrives again; the map is then kept.
          return setSession((current) =>
            current?.id === message.session?.id ? current : message.session,
          );
        case 'live':
          return setView({ live: message.live, visuals: message.visuals });
        case 'clock':
          clock.sync(message.status, message.seconds);
          return setStatus(message.status);
      }
    });
    connection.current = opened;
    return () => opened.close();
  }, []);

  const [send] = useState(() => (action: ParticipantAction) => connection.current?.send(action));
  /** Shows the change at once. The server records it and answers with the resulting state. */
  const act = (action: ParticipantAction) => {
    setView((current) => {
      const change =
        current && session && applyAction(current.live, action, session.editableFields);
      return change ? { ...current, live: change.state } : current;
    });
    send(action);
  };

  // Nothing here may reveal the state of the experiment, including connection problems.
  return (
    session &&
    view && (
      <Workstation
        key={session.id}
        session={session}
        live={view.live}
        visuals={view.visuals}
        status={status}
        act={act}
        send={send}
      />
    )
  );
}

createRoot(document.getElementById('root')!).render(<Participant />);
