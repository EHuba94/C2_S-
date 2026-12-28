# C2 Aerial Simulation

A local simulation of an air-traffic command workstation, for cognitive workload research. See the [development plan](docs/DEVELOPMENT_PLAN.md).

**Current state:** milestones 0 to 2 are complete. You can run a scenario file in two windows and export the CSV. The scenario editor, participant tools and interventions are not built yet.

## Run it

Requires [Node.js](https://nodejs.org) 22.12 or newer, and Chrome or Edge.

```bash
npm install
```

```bash
npm start
```

Then open <http://127.0.0.1:4400>.

## Run a session

1. Open the **Participant window**, move it to the participant's monitor and press F11 for full screen.
2. Open the **Researcher window**, choose a scenario and select **Load scenario**.
3. Use **Start**, **Pause** and **Stop**. The run also ends by itself when its time is up.
4. When the run has ended, select **Export CSV** if you want to download the table.

Every run is also kept in its own folder in `data/runs/`, whether or not you export it:

| File | Content |
|---|---|
| `timeseries.csv` | The same table as the download, one row per second |
| `events.jsonl` | Events with exact times, one per line |
| `scenario.json` | The scenario that was used |

Scenario files are in `data/scenarios/`. Copy `demo.json` to make your own until the editor is ready.

`movementSpeedup` in a scenario sets how many times faster aircraft move on the map than their displayed speed. At true speed (`1`), an airliner crosses a wide-area map at less than half a pixel per second and seems to stand still. The demo uses `20`. The run clock and the CSV always use real time.

## Drawing test for the lab computer

1. Open **Aircraft drawing test** on the monitor the participant will use, and maximize the window.
2. Select **Start test** and leave the window visible for about 25 seconds.
3. Select **Copy results** and save the text.
4. Repeat with the standard map: <http://127.0.0.1:4400/bench?style=standard>

## Development

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with live reload, at <http://localhost:5173> |
| `npm test` | Unit tests |
| `npm run e2e` | Browser tests |
| `npm run typecheck` | Type checking |
| `npm run lint` | Code rules and formatting |

The map area and tile addresses are set in `config/map.json`.
