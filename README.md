# C2 Aerial Simulation

A local simulation of an air-traffic command workstation, for cognitive workload research. See the [development plan](docs/DEVELOPMENT_PLAN.md).

**Current state:** milestones 0 to 5 are complete. You can build scenarios with interventions in the editor, run them in two windows, let a workload model send signals, and export the CSV. What remains is the check of the whole system under research conditions.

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

### What the participant can do

- **Aircraft:** click an aircraft to open its form. The fields you allowed can be edited, and take effect with **Save** or Enter. Edits change the form and the label, never the flight.
- **Zones:** draw new ones from the panel on the left. Click a zone to rename, recolor, move, reshape or delete it. This never changes the saved scenario.
- **Safety alert:** the red button at the top right.

All input is blocked before the start, during a pause and after the end.

### What is recorded

`cumulative_clicks` counts every press of a mouse button in the participant window. A drag counts once, a double click twice, and a click on the alert button is both a click and an alert. Keys are not counted.

`events.jsonl` has one line for each of these, with the exact time:

| `type` | Details |
|---|---|
| `click` | What was clicked, the position, the window size, and the aircraft or zone |
| `safety_alert` | |
| `field_edited` | Aircraft, field, old and new value |
| `zone_added`, `zone_edited`, `zone_deleted` | The zone, and for edits also how it was before |
| `signal_received` | The signal, who sent it, the state of the run, and which interventions it started or ended |
| `intervention_started`, `intervention_ended` | The intervention, what caused it (`time`, `duration` or `signal`) and the aircraft it applied to at that moment |
| `run_started`, `run_paused`, `run_resumed`, `run_ended` | |

## Build a scenario

In the researcher window, select **New scenario**, or choose a scenario and select **Edit scenario**.

- **Aircraft:** select **Add aircraft**, click the map to place its waypoints in order, then select **Finish route**. **Duplicate** copies the selected aircraft with its route and gives it the next callsign.
- **Zones:** choose a shape, then drag on the map to draw it. Esc cancels. Select a zone to move, reshape, rename, recolor or delete it.
- **Interventions:** see below.
- **Settings:** duration, label fields, fields the participant can edit, and the map.
- **Preview**, below the map: select **Play** to watch the aircraft fly, or drag the slider to any moment of the run.

Target altitude, destination and ETA are optional. Empty values are left out of the aircraft's label.

Nothing is saved until you select **Save**. Scenario files are in `data/scenarios/`.

### Interventions

An intervention changes how some aircraft look for a while. In the editor, open **Interventions** and select **Add intervention**. Then choose:

- **Which aircraft:** all of them, or those that meet every condition, such as an altitude from 30000 ft. While you edit, the map marks the aircraft it applies to.
- **What happens:** hide them, or change their color.
- **When it starts and ends:** at a set time or on a signal, and after a set time or on another signal.

During a run:

- Conditions look at the current values. If the participant edits an aircraft so that it meets them, the intervention applies to it at once.
- If several are active, all apply. Hiding always counts. For two colors, the one higher in the list wins. The CSV joins their names, such as `DECLUTTER|HIGHLIGHT`.
- The form of an aircraft closes when the aircraft is hidden. Text that was not saved is lost.
- A pause also stops the time of an active intervention.
- Repeating the start signal of an active intervention does not extend it.

The participant window never receives the names of interventions or signals.

### Use the same map for every participant

Online map data changes over time. With the Clean map, **Save this area** in Settings downloads the visible area plus a margin of half its size on each side, and the scenario then uses only that copy. It works without internet, and the participant cannot move the map outside it. Saved areas are up to about 80 MB each on disk, in `data/maps/`. To move such a scenario to another computer, copy its folder from there too.

If the participant's window is more than about twice as wide or high as the editor's map, zoom out a little before saving the area. Otherwise the participant's map starts more zoomed in than you set.

### Aircraft speed on the map

An aircraft flies at the speed you give it in knots, multiplied by the **Speed multiplier** below the map. With 450 kt and a multiplier of 10, it moves like an aircraft at 4,500 kt while its label still shows 450 kt. The multiplier applies to all aircraft, so a faster aircraft always looks faster. It is `movementSpeedup` in the file, and new scenarios start at 1, true speed.

At true speed, an airliner crosses a wide-area map at less than half a pixel per second and seems to stand still. The demo uses `20`. The run clock and the CSV always use real time.

## Send signals from a workload model

With the simulation running, send a signal by hand to try it:

```bash
python tools/send_signal.py HIGH_LOAD
```

From your own Python code, copy `tools/send_signal.py` beside it and use:

```python
from send_signal import send_signal

send_signal("HIGH_LOAD", source="my-model")
```

Any other program can send JSON with `POST http://127.0.0.1:4400/api/signals`, or keep a WebSocket open to `ws://127.0.0.1:4400/ws/signals` and send the same JSON there:

```json
{ "signal": "HIGH_LOAD", "source": "my-model" }
```

`source` is optional. The answer lists the interventions that were started and ended. Names must match the scenario exactly, including capital letters. The researcher window shows which signals the scenario waits for, and what the last signal did.

Signals have an effect only while a run is running. During a pause they are recorded but do nothing. Before the start and after the end they are only shown in the researcher window, which is useful for testing the connection.

**If the model runs on another computer**, start the simulation with:

```bash
npm start -- --network-signals
```

It then prints the address to use. Other computers can only send signals, not open any page. There is no password, so use this only on a network you trust. Windows may ask whether to allow the connection.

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
