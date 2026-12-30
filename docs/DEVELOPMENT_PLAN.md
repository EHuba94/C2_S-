# Development Plan: C2 Aerial Simulation System (V1)

Based on PRD v1.0. References such as "PRD 5.4" point to its sections.

## 1. Summary

The system is a small local server plus two browser windows, Researcher and Participant. The server owns the clock, the interventions and the log. The browsers only draw and send input.

The work is split into seven milestones. Milestone 2 already produces a thin version of the whole system: two windows, moving aircraft, and a CSV at the end. Every later milestone adds to something that runs.

Three things matter more than features, because the output is research data:

1. **Reproducibility.** The same scenario must produce the same aircraft motion for every participant.
2. **Correct timing.** There must be exactly one CSV row per simulation second, with no gaps or drift.
3. **No disturbance.** Nothing the participant sees may stutter or hint at the experiment's state.

## 2. What the PRD leaves open

Each point has a default so that work is not blocked. The first five affect the data or the experimental design, so please confirm them before the milestone shown.

| # | Question | Default in this plan | Needed by |
|---|---|---|---|
| Q1 | How many aircraft at once, and how long is a run? The PRD asks for 60 fps but gives no count. | Design for 100 aircraft and 60 minutes; stress-test at 200 | M0 |
| Q2 | Do `Altitude` and `ETA` change by themselves during a run? | **Confirmed: no.** They show the configured value until the participant edits it | M1 |
| Q3 | Can the participant pan and zoom? If so, two participants may see different aircraft. | A per-scenario switch, on by default. `visible_tracks` counts aircraft not hidden by an intervention, even if they are off-screen | M3 |
| Q4 | What happens when two interventions overlap? | Both apply. "Hide" beats color. For two colors, the rule higher in the list wins. The CSV joins names: `DECLUTTER\|HIGHLIGHT` | M5 |
| Q5 | Is one row per second enough? The base columns count clicks but do not record what was clicked, the exact time, or which field was edited. | **Confirmed:** keep the CSV exactly as specified, and also save a local event file with exact times (section 5.4) | M2 |

Smaller defaults, easy to change later:

- **Holding pattern:** the circle passes *through* the final waypoint rather than being centered on it. A centered circle would make the aircraft jump by one radius on arrival. Turns are to the right and the radius is configurable.
- **Pause:** motion, scheduled triggers, fixed-duration timers and CSV rows all stop. Participant input is blocked and not counted. `system_timestamp` therefore shows a gap across a pause, while `sim_second` does not.
- **Row count:** a run of N seconds gives N + 1 rows, from `t = 0` to `t = N`.
- **Safety Alert clicks** also count in `cumulative_clicks`, because the PRD counts every click.
- **A click** is counted when a mouse button is pressed, whichever button it is. A drag (panning the map, moving a form) is therefore one click, and a double click is two. Key presses are not counted.
- **Type edits** change the aircraft's icon as well as its label, matching how intervention rules read the edited value.
- **Repeated `HIGH_LOAD`** while the rule is already active changes nothing, and does not restart a fixed-duration timer.
- **Signals during a pause** are recorded but trigger nothing. Before the start and after the end there is no open event file, so they are only shown to the researcher.
- **A form closed by an intervention** does not reopen afterwards, and unsaved text in it is lost.
- **Field edits** take effect with Save or Enter, not while typing, so half-typed values never reach the label or the log. Closing a form drops unsaved text.
- **In the participant window**, the browser's right-click menu and the links in the map credit do nothing, because they would hide clicks or leave the page. The credit itself stays visible.
- **Participant zone and field edits** affect the current run only, never the saved scenario.
- **All aircraft** are present from `t = 0`.
- **Before the start and after the end**, the participant sees the map without aircraft. While paused, the aircraft stay visible and stand still.
- **Turns at waypoints:** the path has sharp corners, but the icon turns gradually over two seconds.
- **Units:** knots, feet, UTC. The interface is in English.

Changes to the PRD requested on 2026-12-28:

- **Export on demand.** The CSV no longer downloads by itself when a run ends (PRD 5.1 and 5.6). The researcher exports it with a button. Every run is still saved in `data/runs/`.
- **Movement speedup** ("Speed multiplier" in the editor)**.** A scenario setting moves aircraft faster on the map than their displayed speed, because true speeds are barely visible on a wide-area map. Clock, schedule and CSV stay in real time. Displayed speed and ETA therefore do not match the distance covered on the map.

## 3. Architecture

```
 external model ──HTTP/WebSocket──┐
                                  ▼
 ┌──────────────── Local Node server ────────────────┐
 │ run clock · intervention engine · CSV logger      │
 │ scenario files · runtime state (edits, zones)     │
 └───────▲───────────────────────────────▲───────────┘
         │ WebSocket                     │ WebSocket
 ┌───────┴────────┐              ┌───────┴────────┐
 │ Researcher     │              │ Participant    │
 │ window         │              │ window         │
 └────────────────┘              └────────────────┘
   Both windows compute positions with the same shared code
```

### 3.1 Main decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| **A local server owns the run**, instead of the two windows syncing through `BroadcastChannel` | A server is needed anyway to receive external signals. Browsers slow down timers in background windows, which would corrupt a one-second log kept in a browser. It also carries over to the multi-computer phase. | `BroadcastChannel`: simpler, but has both problems and works on one machine only |
| **Aircraft position is a pure function of simulation time**: `positionAt(aircraft, t)` | Motion is identical on every run, whatever the frame rate. The server sends only the clock; each window draws at full speed. Easy to test. | Stepping positions every tick: accumulates error and must stream every position |
| **Displayed fields are stored separately from flight data** | The PRD requires that editing `Speed` changes the label but not the motion. Separate data makes a mistake here impossible, rather than something to remember. | One shared `speed` value |
| **MapLibre GL JS** | The Clean view needs a vector map whose roads and labels can be removed. MapLibre also draws the standard OSM image tiles, so one library covers both. | Leaflet: has no built-in vector map support |
| **Aircraft drawn in an overlay above the map**, behind a `TrackRenderer` interface | Real SVG icons, simple click handling, labels that overlap freely. Passed the M0 lab test. | Painting on one canvas: also passed, but makes clicks and highlighting harder |

### 3.2 Technology

| Area | Choice |
|---|---|
| Language | TypeScript for server and browser, in one npm workspace |
| Server | Node 22, Fastify, `ws` |
| Interface | React, Vite |
| Map and drawing | MapLibre GL JS, Terra Draw (has freehand, circle, rectangle and select modes) |
| Validation | Zod, for scenario files, messages and signals |
| Tests | Vitest, Playwright |

Pin TypeScript to 6.0.x for now: the current `typescript-eslint` (8.78) accepts only versions below 6.1, while the latest TypeScript is 7.1.

### 3.3 Code layout

```
packages/core/        No browser or server code; fully unit-tested
  scenario/           Schema, validation, version upgrades
  simulation/         positionAt, waypoint routes, holding pattern, run clock
  interventions/      Rule matching, triggers, effects registry
  logging/            Column registry, all metrics in one file
  protocol/           Message types shared by server and browser
apps/server/          Run controller, WebSocket, signal API, file storage
apps/web/
  researcher/         Editor and run control
  participant/        C2 workstation
  map/                Base styles, TrackRenderer, zone drawing
tools/                Example signal sender (Python) for the workload model
data/scenarios/       Saved scenarios (JSON)
data/runs/            Output of each run (not committed to git)
```

## 4. Milestones

Size is relative effort: S, M or L. M3 and M4 can run in parallel after M2; everything else is in order.

### M0: Foundations and risk checks (M)

Settle the uncertain parts before building on them.

- Set up the workspace, type checking, linting, tests, and one `npm start` command.
- Draw 100 and 200 moving, rotating, labeled aircraft over the map and measure the frame rate **on the lab computer**.
- Turn the Clean style check into a real style (land, water and borders only), read the tile providers' terms, and choose the tile source (section 6).
- Confirm that Terra Draw can create and edit all three zone shapes.

**Done when:** the renderer and tile source are chosen from measurements and recorded in the repo.

**Status:** complete. SVG drawing was chosen from the lab results in the [M0 decisions](decisions/m0-map-and-rendering.md).

### M1: Simulation core (M)

- Scenario schema with a version number: aircraft, routes, zones, map style, field permissions, rules, duration.
- `positionAt`: multi-waypoint routes, then the holding pattern.
- Run clock with start, pause, resume, stop and automatic end.

**Done when:** unit tests show the same scenario and time always give the same position, there is no jump on entering the holding circle, and pausing does not shift later motion.

**Status:** complete. An example scenario is in `data/scenarios/demo.json`.

### M2: End-to-end skeleton (M)

- Server, WebSocket connection, and both windows opening from one launcher page.
- Start, Pause and Stop controlling the participant window, and Export CSV after the run.
- Aircraft with icons and labels, loaded from a hand-written scenario file.
- CSV logger with the column registry and all eight base columns. Those without a feature behind them yet report zero or `NONE`.

**Done when:** an automated test starts, pauses and stops a run across two windows and checks the downloaded CSV row by row.

**Status:** complete. The event file records the run itself (start, pause, resume, end); M4 added clicks, edits and alerts, and M5 adds signals.

### M3: Scenario editor (L)

- Aircraft list, waypoint placement and dragging, Duplicate Aircraft.
- Route lines drawn from the simulation's own path. Aircraft fly the shortest path on the globe, which looks slightly curved on the map over long legs, so a straight line would not match.
- Zone drawing with name and color.
- Selectors for label fields, editable fields and map style; duration; movement speedup.
- Save, load and duplicate scenarios. Invalid files give a clear message.
- Save the study area of the Clean map to disk, within OpenFreeMap's download limits.

**Done when:** a researcher can build a 30-aircraft scenario without touching a file, and saving then loading gives an identical scenario.

**Status:** complete, and covered by automated tests, including the 30-aircraft scenario. Intervention rules already in a file are kept when it is edited; the editor for them comes with M5. After the first trial (2026-12-29): target altitude is optional, zones are drawn by dragging, and the speed multiplier is shown next to a playable preview, with true speed as the default.

### M4: Participant workstation (L)

- Dark navy theme, Up Bar with logo and Local/UTC clocks, empty Down Bar, collapsible Left Side Panel.
- Aircraft forms: cascade from the top left, drag, close individually, only permitted fields editable.
- Zones: add from the panel; edit or delete by clicking on the map.
- Safety Alert button at the top right of the map, never covered by a form.
- Click capture at the top of the page, so no component can swallow a click.

**Done when:** a test proves an edited `Speed` changes the label and form but not the position, and that a scripted sequence of clicks gives the exact expected count.

**Status:** complete, and covered by automated tests. The logo is a placeholder. Zone names are shown in the zone's form, not on the map.

### M5: Interventions and external signals (L)

- Rule model: **match** (aircraft criteria), **trigger** (time or signal), **revert** (counter-signal or duration), **effect** (hide or color).
- Rules re-evaluated whenever a value changes, including participant edits.
- Open forms close when their aircraft is hidden.
- Signal endpoint over HTTP and WebSocket, a Python example, and signal status in the Researcher view.
- Rule editor in the Researcher view.

**Done when:** tests cover every trigger and revert combination, overlapping rules, and an edit that moves an aircraft into a rule; and a signal reaches the participant screen in under 200 ms on one machine.

**Status:** complete, and covered by automated tests. On the development machine a signal took 25 to 33 ms to reach the screen (20 signals, HTTP and WebSocket). Not yet tried with the real workload model; that is part of M6.

### M6: Research readiness (M)

- Full-length run at the target aircraft count, checking frame rate, memory and row timing.
- Two runs of one scenario with the same scripted inputs and signals: CSVs must match except for `system_timestamp`.
- Setup on a clean lab computer, plus a short researcher guide covering setup, running a session, the signal API and the CSV columns.
- A full pilot session on two monitors with the real workload model.

**Done when:** the pilot session's CSV can be aligned with its audio recording and model output.

**Status:** everything except the pilot session is complete. The [researcher guide](RESEARCHER_GUIDE.md) covers setup, sessions, signals and the CSV columns. `npm run check-run` checks the files of a finished run. An automated test plays the same session twice and compares the data.

Full-length run on 2026-12-30, in the cloud session with a virtual screen and no map tiles: 60 minutes, 100 aircraft, one pause of 20 seconds, and a scripted participant and model.

| Check | Result |
|---|---|
| Rows | 3,601 of 3,601, at most 3 ms from the time they were due, no drift |
| Recorded actions | 2,341 clicks and 293 safety alerts, exactly as many as were made; 678 edits and 220 signals |
| Frame rate | 60 fps throughout; 99% of frames within 16.8 ms, the longest 67 ms |
| Memory | Participant page 8 to 10 MB, server at most 87 MB after starting, both steady |

Still to be done in the lab: the frame rate on the participant's monitor with the real map, and the pilot session with audio and the real workload model.

## 5. Key designs

### 5.1 Interventions

Each effect is one entry in `packages/core/src/interventions/effects.ts`. It turns its settings into visual changes such as `{ hidden: true }` or `{ color: "#ffb000" }`. The renderer only applies the merged result and knows nothing about rules, so a new effect such as "dim" or "shrink label" does not touch the engine.

### 5.2 Signal API

```
POST http://127.0.0.1:<port>/api/signals
Content-Type: application/json

{ "signal": "HIGH_LOAD", "source": "workload-model" }
```

Signal names are plain text matched against the scenario's rules, so the model can add new levels without code changes. The server listens only on the local machine by default. Accepting signals from the local network, which PRD section 4 allows, is a startup option (`--network-signals`), and opens only the signal addresses. A lasting connection is available at `/ws/signals`, with the same messages. The server checks the origin of browser connections, so an unrelated website open on the same computer cannot control a run.

### 5.3 CSV logger

Each column is one line in `packages/core/src/logging/columns.ts`: a name plus its type, which is cumulative (total so far), instantaneous (count in the last second) or snapshot (value read when the row is written).

The sampler compares elapsed time against the clock instead of trusting a one-second timer. If the computer stalls, each missed second is still written, stamped with the time it was due. Triggers due in a given second are applied before that second's row is written.

### 5.4 Run output

Each run gets a folder in `data/runs/`:

| File | Content | In the PRD? |
|---|---|---|
| `timeseries.csv` | The one-second table. **Export CSV** in the Researcher window downloads it | Yes, but see section 2 |
| `events.jsonl` | Every click, edit, alert, signal and intervention change, with exact time and target | **Addition** (Q5) |
| `scenario.json` | Exact copy of the scenario used. The software version and participant code are in the first line of the event file | **Addition** |

The event file is recommended because this data cannot be recovered later. Reaction time to an alert, for example, cannot be measured below one second from the CSV alone. The researcher can enter an optional participant code at the start, used in the file name.

## 6. Constraints and environment

**Map tiles.** The PRD assumes internet access, so hosted tiles are acceptable for V1. A quick check during planning drew both views in MapLibre, without API keys: standard OSM image tiles, and a Clean style using only the background, water and border layers of OpenFreeMap's vector tiles. Borders at sea also appear in the Clean view and can be filtered out if unwanted. Two points need attention:

- *Reproducibility:* hosted map data changes over time (OpenFreeMap's tile address carries a build date), so participants tested months apart could see different maps. For the Clean view, a saved local copy of the study area removes this problem and also works offline. **Recommended, and planned for M3.** The Standard view cannot be saved this way. The tile source is a setting in `config/map.json`.
- *Terms of use:* OpenStreetMap's public tile server has a usage policy, and visible attribution to OpenStreetMap is required. OpenStreetMap forbids offline use and automated browsing of its tiles; OpenFreeMap allows saving limited areas. See the [M0 decisions](decisions/m0-map-and-rendering.md).

**Development in the cloud session.** Node 22, Python 3.13 and Chromium are available, which covers building and automated tests. It cannot answer everything:

| Check | Where |
|---|---|
| Logic, CSV accuracy, two-window sync | Cloud session, automated |
| Map appearance with real tiles | Lab computer; single still views in the cloud session |
| 60 fps, two physical monitors, real workload model | Lab computer only |

Automated tests use a small built-in map, so they never depend on a tile server.

**Lab computer.** Needs Node 22 and a current Chrome or Edge. The operating system is not stated in the PRD; the start command will work on Windows, macOS and Linux.

## 7. Preparing for future phases

V1 builds the connection points, not the features.

| Future feature (PRD 2.2) | What V1 already provides | What remains |
|---|---|---|
| Several computers on a LAN | Server-owned state; windows connect by WebSocket | Network address setup, access control, clock offset between machines |
| Live aircraft control by the researcher | All changes go through typed server messages; flight data is separate from displayed data | Position must then also depend on a recorded list of route changes, so that replay stays exact |
| Live intervention override | Triggers are separate from effects | A "manual" trigger type and a button |
| Down Bar data | A layout slot with access to run state | The content |
| More operator tools | The Left Side Panel is built from a list of tools | One entry per tool |
| Finer intervention control | Each effect declares its own settings | Showing those settings in the rule editor |

## 8. Risks

| Risk | Effect | Response |
|---|---|---|
| Frame rate drops with many labeled aircraft | Distorts the workload being measured | Passed in M0; measure again in M6 on the participant's monitor; canvas version kept in git history as fallback |
| Participant screen reveals the experiment state | Biases the participant | No run timer, rule name or signal status is sent to the participant window |
| Map data changes during a study | Participants see different maps | Local map file for the Clean view |
| Log timing drifts or skips | Unusable data | Clock-based sampler, full-length test in M6 |
| Editing a scenario partway through a study | Conditions no longer match | Scenario copy saved with every run |
| Browser zoom, notifications or shortcuts interrupt a session | Lost or biased session | Full-screen participant window; checklist in the researcher guide |

## 9. Requirement coverage

| PRD section | Milestone |
|---|---|
| 5.1 Scenario management | M1 (schema), M2 (run control), M3 (editor) |
| 5.2 Aircraft | M1 (motion), M2 (icons, labels), M3 (setup), M4 (forms, edits) |
| 5.3 Zones | M3 (researcher), M4 (participant) |
| 5.4 Interventions | M5 |
| 5.5 Safety Alert, click tracking | M4 |
| 5.6 CSV export | M2 (all columns), completed as M4 and M5 supply data |
| 6.1 Participant interface | M4 |
| 6.2 Researcher interface | M2 (runtime), M3 (configuration), M5 (rules, signal status) |
| 7, 8 Assumptions and constraints | M0, M6 |
