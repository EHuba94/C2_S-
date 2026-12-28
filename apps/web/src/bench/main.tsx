import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createMap, styleFromUrl } from '../map/createMap';
import { TRACK_COLORS } from '../map/styles';
import '../theme.css';
import { measure, type RendererName } from './measure';
import type { FrameStats } from './stats';

const CASES: { renderer: RendererName; count: number }[] = [
  { renderer: 'SVG', count: 100 },
  { renderer: 'SVG', count: 200 },
  { renderer: 'Canvas', count: 100 },
  { renderer: 'Canvas', count: 200 },
];
const seconds = Number(new URLSearchParams(location.search).get('seconds') ?? 10);
const style = styleFromUrl();

type Row = (typeof CASES)[number] & FrameStats;

const COLUMNS: [string, (row: Row) => string][] = [
  ['Drawing method', (r) => r.renderer],
  ['Aircraft', (r) => String(r.count)],
  ['Frames per second', (r) => r.fps.toFixed(1)],
  ['Late frames', (r) => `${r.latePercent.toFixed(1)}%`],
  ['99% of frames within', (r) => `${r.p99Ms.toFixed(1)} ms`],
  ['Longest frame', (r) => `${r.longestMs.toFixed(1)} ms`],
  ['Work per frame', (r) => `${r.workMs.toFixed(2)} ms`],
  ['Smooth at 60 fps', (r) => (r.smooth ? 'Yes' : 'No')],
];

const asText = (rows: Row[]) =>
  [
    `Map: ${style}, window ${innerWidth}x${innerHeight}, scale ${devicePixelRatio}`,
    navigator.userAgent,
    COLUMNS.map(([title]) => title).join('\t'),
    ...rows.map((row) => COLUMNS.map(([, value]) => value(row)).join('\t')),
  ].join('\n');

function Bench() {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap>();
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState('Loading map…');
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let created: MapLibreMap | undefined;
    let cancelled = false;
    createMap(container.current!, style).then(
      (loaded) => {
        created = loaded;
        if (cancelled) return loaded.remove();
        setMap(loaded);
        setStatus('Maximize this window, then start. Keep it visible until the test ends.');
      },
      (error: Error) => setStatus(error.message),
    );
    return () => {
      cancelled = true;
      created?.remove();
    };
  }, []);

  async function run() {
    setRunning(true);
    setRows([]);
    try {
      for (const [i, test] of CASES.entries()) {
        setStatus(`Test ${i + 1} of ${CASES.length}: ${test.renderer}, ${test.count} aircraft`);
        const stats = await measure(map!, test.renderer, test.count, TRACK_COLORS[style], seconds);
        setRows((done) => [...done, { ...test, ...stats }]);
      }
      setStatus('Finished.');
    } catch (error) {
      setStatus(`Test stopped: ${(error as Error).message}`);
    }
    setRunning(false);
  }

  return (
    <div className="check">
      <header>
        <button disabled={!map || running} onClick={run}>
          Start test
        </button>
        <button
          disabled={rows.length < CASES.length}
          onClick={() =>
            navigator.clipboard.writeText(asText(rows)).then(
              () => setStatus('Results copied.'),
              () => setStatus('Copying was blocked. Select the table and copy it by hand.'),
            )
          }
        >
          Copy results
        </button>
        <p role="status">{status}</p>
      </header>
      <div className="map" ref={container} />
      {rows.length > 0 && (
        <div className="results">
          <table>
            <thead>
              <tr>
                {COLUMNS.map(([title]) => (
                  <th key={title}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.renderer + row.count}>
                  {COLUMNS.map(([title, value]) => (
                    <td key={title}>{value(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Bench />);
