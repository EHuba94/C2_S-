import { useEffect, useState } from 'react';
import type { ZoneTool } from '../map/ZoneEditor';
import { ZONE_TOOLS, ZoneToolIcon } from '../map/zoneTools';

const timeIn = (timeZone?: string) =>
  new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone });
const LOCAL = timeIn();
const UTC = timeIn('UTC');

function Clocks() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      setNow(new Date());
      // Just after the next full second, so that no second is skipped or shown late.
      timer = setTimeout(next, 1005 - (Date.now() % 1000));
    };
    next();
    return () => clearTimeout(timer);
  }, []);
  return (
    <dl className="clocks">
      <dt>Local</dt>
      <dd>{LOCAL.format(now)}</dd>
      <dt>UTC</dt>
      <dd>{UTC.format(now)}</dd>
    </dl>
  );
}

export const UpBar = () => (
  <header className="up-bar" data-click="up_bar">
    <div className="logo">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="5" />
        <path d="M12 12 19 5M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
      C2 Air Picture
    </div>
    <Clocks />
  </header>
);

/** Kept free for tactical data in a later version. */
export const DownBar = () => <footer className="down-bar" data-click="down_bar" />;

export function SidePanel({
  tool,
  setTool,
}: {
  tool: ZoneTool | null;
  setTool: (tool: ZoneTool | null) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  /** Later operator actions can be added to this list. */
  const actions = (Object.keys(ZONE_TOOLS) as ZoneTool[]).map((name) => ({
    name: `Add ${ZONE_TOOLS[name].name.toLowerCase()} zone`,
    icon: <ZoneToolIcon tool={name} />,
    active: tool === name,
    click: `add_${name}_zone`,
    run: () => setTool(tool === name ? null : name),
  }));
  return (
    <nav className="side-panel" data-click="side_panel" data-expanded={expanded}>
      <button
        aria-expanded={expanded}
        aria-label={expanded ? 'Collapse panel' : 'Expand panel'}
        title={expanded ? 'Collapse panel' : 'Expand panel'}
        data-click="side_panel_toggle"
        onClick={() => setExpanded(!expanded)}
      >
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      {actions.map(({ name, icon, active, click, run }) => (
        <button
          key={name}
          aria-label={name}
          aria-pressed={active}
          title={expanded ? undefined : name}
          data-click={click}
          onClick={run}
        >
          {icon}
          {expanded && <span>{name}</span>}
        </button>
      ))}
    </nav>
  );
}
