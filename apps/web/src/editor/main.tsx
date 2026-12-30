import {
  addZone,
  newScenario,
  parseScenario,
  updateAircraft,
  updateZone,
  type ParseResult,
  type Scenario,
} from '@c2/core';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createMap, loadMapConfig, styleFromUrl } from '../map/createMap';
import { DrawingHint } from '../map/zoneTools';
import '../theme.css';
import { AircraftPanel } from './AircraftPanel';
import { EditorMap, type Selection, type Tool } from './EditorMap';
import { RulesPanel } from './RulesPanel';
import { SettingsPanel } from './SettingsPanel';
import { NumberField } from './inputs';
import { ZonesPanel } from './ZonesPanel';

export interface PanelProps {
  scenario: Scenario;
  change: (edit: (scenario: Scenario) => Scenario) => void;
  selection: Selection;
  select: (selection: Selection) => void;
  tool: Tool;
  setTool: (tool: Tool) => void;
  map: EditorMap | null;
  view: MapLibreMap | null;
}

const TABS = {
  aircraft: 'Aircraft',
  zones: 'Zones',
  rules: 'Interventions',
  settings: 'Settings',
};
type Tab = keyof typeof TABS;

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function Editor({ initial, initialFile }: { initial: Scenario; initialFile: string | null }) {
  const [scenario, setScenario] = useState(initial);
  const [file, setFile] = useState(initialFile);
  const [saved, setSaved] = useState(initialFile ? JSON.stringify(initial) : '');
  const [selection, setSelection] = useState<Selection>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [tab, setTab] = useState<Tab>('aircraft');
  /** Position in the list of rules, because rule names change while they are typed. */
  const [ruleIndex, setRuleIndex] = useState<number | null>(null);
  const [previewSecond, setPreviewSecond] = useState(0);
  const [playRequested, setPlayRequested] = useState(false);
  const [message, setMessage] = useState<string[]>([]);
  const [map, setMap] = useState<EditorMap | null>(null);
  const [view, setView] = useState<MapLibreMap | null>(null);
  const container = useRef<HTMLDivElement>(null);
  /** Where the map was before a style change, so that the view does not jump. */
  const lastView = useRef(initial.map);

  const unsaved = JSON.stringify(scenario) !== saved;
  const { style, savedArea } = scenario.map;
  const duration = scenario.durationSeconds > 0 ? scenario.durationSeconds : 0;
  const shownSecond = Math.min(previewSecond, duration);
  const playing = playRequested && previewSecond < duration;

  const select = (next: Selection) => {
    setSelection(next);
    setTool('select');
    if (next) setTab(next.kind === 'aircraft' ? 'aircraft' : 'zones');
  };
  const onZoneDrawn = useEffectEvent((id: string, shape: Scenario['zones'][number]['shape']) => {
    setScenario((current) => addZone(current, id, shape));
    select({ kind: 'zone', id });
  });
  const onSelect = useEffectEvent(select);

  useEffect(() => {
    let created: MapLibreMap | undefined;
    let editor: EditorMap | undefined;
    let cancelled = false;
    const mapStyle = styleFromUrl() ?? style;
    const { center, zoom } = lastView.current;
    createMap(container.current!, { style: mapStyle, center, zoom, savedArea }).then(
      async (loaded) => {
        created = loaded;
        if (cancelled) return loaded.remove();
        await loaded.once('style.load');
        if (cancelled) return;
        editor = new EditorMap(loaded, mapStyle, {
          select: (next) => onSelect(next),
          addWaypoint: (id, point) =>
            setScenario((current) =>
              updateAircraft(current, id, ({ route }) => ({ route: [...route, point] })),
            ),
          setRoute: (id, route) =>
            setScenario((current) => updateAircraft(current, id, () => ({ route }))),
          zoneDrawn: (id, shape) => onZoneDrawn(id, shape),
          zoneReshaped: (id, shape) => setScenario((current) => updateZone(current, id, { shape })),
        });
        setMap(editor);
        setView(loaded);
      },
      (error: Error) => setMessage([error.message]),
    );
    return () => {
      cancelled = true;
      if (editor) lastView.current = { ...lastView.current, ...editor.currentView() };
      setMap(null);
      setView(null);
      editor?.destroy();
      created?.remove();
    };
  }, [style, savedArea]);

  useEffect(() => {
    const shownRule = tab === 'rules' ? (scenario.rules[ruleIndex ?? -1] ?? null) : null;
    map?.update({ scenario, selection, tool, shownRule });
  }, [map, scenario, selection, tool, tab, ruleIndex]);

  useEffect(() => map?.preview(shownSecond), [map, shownSecond]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const passed = Math.max(0, now - last) / 1000;
      last = now;
      setPreviewSecond((second) => second + passed);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  useEffect(() => {
    if (tool === 'select') return;
    const cancel = (event: KeyboardEvent) => event.key === 'Escape' && setTool('select');
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [tool]);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  /** Saves over the current file, or as a new one. */
  async function save(toSave: Scenario, target: string | null) {
    const checked = parseScenario(toSave);
    if (!checked.ok) return setMessage(['Not saved. Please correct:', ...checked.problems]);
    try {
      const response = await fetch(
        target ? `/api/scenarios/${encodeURIComponent(target)}` : '/api/scenarios',
        {
          method: target ? 'PUT' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(checked.scenario),
        },
      );
      const result = (await response.json()) as { file: string; problems?: string[] };
      if (!response.ok) return setMessage(['Not saved.', ...(result.problems ?? [])]);
      // Keep any edits made while saving; only the name can differ, for a copy.
      setScenario((current) => ({ ...current, name: toSave.name }));
      setSaved(JSON.stringify(toSave));
      setFile(result.file);
      const address = new URL(location.href);
      address.searchParams.set('file', result.file);
      history.replaceState(null, '', address);
      setMessage([`Saved as ${result.file}`]);
    } catch (error) {
      setMessage(['Not saved. Is the simulation server running?', (error as Error).message]);
    }
  }

  const panel: PanelProps = {
    scenario,
    change: setScenario,
    selection,
    select,
    tool,
    setTool,
    map,
    view,
  };

  return (
    <div className="editor">
      <div className="editor-map">
        <div className="map" ref={container} />
        {tool !== 'select' && tool !== 'waypoints' && (
          <DrawingHint tool={tool} onCancel={() => setTool('select')} />
        )}
        <div className="preview">
          <button
            onClick={() => {
              if (previewSecond >= duration) setPreviewSecond(0);
              setPlayRequested(!playing);
            }}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <input
            type="range"
            aria-label="Preview"
            step="any"
            min={0}
            max={duration}
            value={shownSecond}
            onChange={(event) => setPreviewSecond(Number(event.target.value))}
          />
          <output role="timer">{formatTime(shownSecond)}</output>
          <NumberField
            label="Speed multiplier, all aircraft: ×"
            value={scenario.movementSpeedup}
            onChange={(movementSpeedup) =>
              setScenario((current) => ({ ...current, movementSpeedup }))
            }
            step="any"
          />
        </div>
      </div>
      <aside>
        <header>
          <a href="/researcher">Back to runs</a>
          <h1>{scenario.name || 'No name'}</h1>
          <div className="controls">
            <button disabled={!unsaved} onClick={() => save(scenario, file)}>
              Save
            </button>
            <button
              disabled={!file}
              onClick={() => save({ ...scenario, name: `${scenario.name} copy` }, null)}
            >
              Save as copy
            </button>
            <span className="hint">{unsaved ? 'Unsaved changes' : 'All changes saved'}</span>
          </div>
          {message.length > 0 && (
            <div role="alert" className={message[0]!.startsWith('Saved') ? '' : 'problem'}>
              {message.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          )}
          <nav className="controls">
            {(Object.keys(TABS) as Tab[]).map((name) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  setTab(name);
                  if (name === 'rules') setSelection(null);
                  setTool('select');
                }}
              >
                {TABS[name]}
              </button>
            ))}
          </nav>
        </header>
        {tab === 'aircraft' && <AircraftPanel {...panel} />}
        {tab === 'zones' && <ZonesPanel {...panel} />}
        {tab === 'rules' && (
          <RulesPanel
            scenario={scenario}
            change={setScenario}
            index={ruleIndex}
            setIndex={setRuleIndex}
          />
        )}
        {tab === 'settings' && <SettingsPanel {...panel} />}
      </aside>
    </div>
  );
}

/** The scenario named in the page address, or a new one. */
async function open(file: string | null): Promise<Scenario> {
  if (!file) {
    const { center, zoom } = await loadMapConfig();
    return newScenario({ center: { lon: center[0], lat: center[1] }, zoom });
  }
  const response = await fetch(`/api/scenarios/${encodeURIComponent(file)}`);
  const result = (await response.json()) as ParseResult;
  if (!result.ok) throw new Error(`${file} cannot be opened:\n${result.problems.join('\n')}`);
  return result.scenario;
}

const root = createRoot(document.getElementById('root')!);
const file = new URLSearchParams(location.search).get('file');
open(file).then(
  (scenario) => root.render(<Editor initial={scenario} initialFile={file} />),
  (error: Error) =>
    root.render(
      <main className="researcher">
        <p role="alert" className="problem">
          {error.message}
        </p>
        <a href="/researcher">Back to runs</a>
      </main>,
    ),
);
