import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createMap, styleFromUrl } from '../map/createMap';
import { ZoneEditor, type ZoneTool } from '../map/ZoneEditor';
import '../theme.css';

const TOOLS: Record<ZoneTool, string> = {
  select: 'Select and edit',
  freehand: 'Freehand polygon',
  circle: 'Circle',
  rectangle: 'Rectangle',
};

function ZoneCheck() {
  const container = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<ZoneEditor>();
  const [tool, setTool] = useState<ZoneTool>('select');
  const [status, setStatus] = useState('Loading map…');

  useEffect(() => {
    let map: MapLibreMap | undefined;
    let cancelled = false;
    createMap(container.current!, { style: styleFromUrl() ?? 'clean' }).then(
      async (loaded) => {
        map = loaded;
        await loaded.once('load');
        if (cancelled) return;
        const created = new ZoneEditor(
          loaded,
          () => setStatus(`Zones: ${created.zones().length}`),
          setTool,
        );
        setEditor(created);
        setStatus('Zones: 0');
        // Lets the automated test read zone shapes.
        Object.assign(window, { zoneEditor: created });
      },
      (error: Error) => setStatus(error.message),
    );
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, []);

  return (
    <div className="check">
      <header>
        {(Object.keys(TOOLS) as ZoneTool[]).map((name) => (
          <button
            key={name}
            aria-pressed={tool === name}
            disabled={!editor}
            onClick={() => {
              editor!.setTool(name);
              setTool(name);
            }}
          >
            {TOOLS[name]}
          </button>
        ))}
        <button disabled={!editor} onClick={() => editor!.setSelectedColor('#ff5c7a')}>
          Make red
        </button>
        <button disabled={!editor} onClick={() => editor!.deleteSelected()}>
          Delete
        </button>
        <p role="status">{status}</p>
      </header>
      <div className="map" ref={container} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<ZoneCheck />);
