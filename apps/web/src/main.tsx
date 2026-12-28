import { createRoot } from 'react-dom/client';
import './theme.css';

createRoot(document.getElementById('root')!).render(
  <main className="launcher">
    <h1>C2 Simulation</h1>
    <ul>
      <li>
        <a href="/researcher" target="_blank">
          Researcher window
        </a>
        : load a scenario and control the run.
      </li>
      <li>
        <a href="/editor" target="_blank">
          Scenario editor
        </a>
        : create a new scenario.
      </li>
      <li>
        <a href="/participant" target="_blank">
          Participant window
        </a>
        : move it to the participant's monitor and press F11 for full screen.
      </li>
    </ul>
    <p>Setup check for this computer:</p>
    <ul>
      <li>
        <a href="/bench">Aircraft drawing test</a>: measures how smoothly this computer draws 100
        and 200 aircraft.
      </li>
    </ul>
  </main>,
);
