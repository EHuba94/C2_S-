import { createRoot } from 'react-dom/client';
import './theme.css';

createRoot(document.getElementById('root')!).render(
  <main className="launcher">
    <h1>C2 Simulation</h1>
    <p>Setup checks for this computer:</p>
    <ul>
      <li>
        <a href="/bench">Aircraft drawing test</a>: measures how smoothly this computer draws 100
        and 200 aircraft.
      </li>
      <li>
        <a href="/zones">Zone drawing check</a>: draw and edit the three zone shapes.
      </li>
    </ul>
  </main>,
);
