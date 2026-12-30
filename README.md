# C2 Aerial Simulation

A local simulation of an air-traffic command workstation, for cognitive workload research.

- [Researcher guide](docs/RESEARCHER_GUIDE.md): setup, scenarios, sessions, data and signals
- [Development plan](docs/DEVELOPMENT_PLAN.md): requirements, decisions and status

**Current state:** all planned parts are built and tested. A pilot session in the lab with the real workload model is still to be done.

## Run it

Requires [Node.js](https://nodejs.org) 22.12 or newer, and Chrome or Edge.

```bash
npm install
```

```bash
npm start
```

Then open <http://127.0.0.1:4400>.

## Development

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with live reload, at <http://localhost:5173> |
| `npm test` | Unit tests |
| `npm run e2e` | Browser tests |
| `npm run check-run` | Checks the files of the newest run |
| `npm run typecheck` | Type checking |
| `npm run lint` | Code rules and formatting |

The map area and tile addresses are set in `config/map.json`.
