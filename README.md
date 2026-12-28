# C2 Aerial Simulation

A local simulation of an air-traffic command workstation, for cognitive workload research. See the [development plan](docs/DEVELOPMENT_PLAN.md).

**Current state:** milestones 0 (setup checks) and 1 (simulation core) are complete. The core is tested but not connected to a screen yet; that is milestone 2.

## Run it

Requires [Node.js](https://nodejs.org) 22.12 or newer, and Chrome or Edge.

```bash
npm install
```

```bash
npm start
```

Then open <http://127.0.0.1:4400>.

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
