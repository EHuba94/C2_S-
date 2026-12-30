# Researcher guide

[Set up a computer](#set-up-a-computer) · [Build a scenario](#build-a-scenario) · [Run a session](#run-a-session) · [Data](#data) · [Match the data with audio and your model](#match-the-data-with-audio-and-your-model) · [Send signals](#send-signals-from-a-workload-model) · [If something goes wrong](#if-something-goes-wrong)

## Set up a computer

Do this once for each computer.

1. Install [Node.js](https://nodejs.org) 22.12 or newer, and Chrome or Edge. Sending signals with the Python example also needs Python 3.8 or newer.
2. Copy this project to the computer and open a terminal in its folder.
3. Install the parts it needs. This requires internet access and takes a minute or two:

   ```bash
   npm install
   ```

4. Start the simulation, and leave the terminal open while you use it:

   ```bash
   npm start
   ```

5. Open <http://127.0.0.1:4400>.
6. Run the **Aircraft drawing test** on the participant's monitor: maximize the window, select **Start test**, and leave it visible for about 25 seconds. "Smooth at 60 fps" should say **Yes** in every row. The standard map has its own test at <http://127.0.0.1:4400/bench?style=standard>.
7. In the system settings, turn off sleep and the screen saver, and set updates so that they cannot restart the computer during a session.

To use scenarios from another computer, copy their files from `data/scenarios/`. If a scenario uses a saved map area, copy that folder from `data/maps/` too.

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

### Distances

The bar at the bottom left of every map shows a distance in nautical miles (NM), also in the participant window. One knot is one nautical mile per hour, so at a multiplier of 1 a 450 kt aircraft covers 450 NM in an hour. With a multiplier of 10 it covers 4,500 NM, so a participant cannot work out arrival times from the label and the bar.

The bar is exact at the middle height of the map. A flat map stretches towards the poles, so on a wide map the bar can be several percent off near the top and bottom.

In the editor, a selected aircraft also shows the length of each part of its route, the total, and the time in the run at which it reaches its last waypoint. Participants never see these.

## Run a session

**Before the participant arrives**

1. Restart the computer, close other programs, and turn on "Do not disturb" so that no notification appears.
2. Start the simulation, then your workload model. Send one signal and check that **Last signal** in the researcher window shows it.
3. Open the **Participant window**, move it to the participant's monitor and press F11 for full screen. Set the browser zoom to 100% (Ctrl+0, or Cmd+0 on a Mac).
4. In the **Researcher window**, enter the participant code, choose the scenario and select **Load scenario**. Use codes, never names: the code becomes part of the file name.
5. Check that **Participant window** says "Connected".

**During the session**

1. Start the audio recording and leave the recorder near your mouse.
2. Select **Start**. The click can be heard in the recording and marks second 0.
3. Keep both windows open. **Pause** freezes the participant's screen and stops the run's time. **Stop** ends the run for good.
4. The run ends by itself when its time is up.

**After the session**

1. Select **Export CSV** if you want to download the table. The run is saved in `data/runs/` in any case.
2. Check the files of the newest run, in a second terminal:

   ```bash
   npm run check-run
   ```

   It compares the table with the event file, which is written separately, and should say "No problems found". For an older run, add its folder: `npm run check-run data/runs/<folder>`.

3. Copy the run's folder to your backup.

**During a study**, do not change the scenario or update the software between participants. Each run keeps a copy of its scenario and records the software version, so you can check this later: the same text after `files` in `softwareVersion` means the same program.

### What the participant can do

- **Aircraft:** click an aircraft to open its form. The fields you allowed can be edited, and take effect with **Save** or Enter. Edits change the form and the label, never the flight.
- **Zones:** draw new ones from the panel on the left. Click a zone to rename, recolor, move, reshape or delete it. This never changes the saved scenario.
- **Safety alert:** the red button at the top right.

All input is blocked before the start, during a pause and after the end.

## Data

Every run has its own folder in `data/runs/`, named after its start time (UTC), scenario and participant code:

| File | Content |
|---|---|
| `timeseries.csv` | One row per second, the same table as the download |
| `events.jsonl` | Events with exact times, one per line |
| `scenario.json` | The scenario that was used |

### Columns of the CSV

A run of N seconds has N + 1 rows, from second 0 to second N. Each row shows the state after everything that happened up to that second.

| Column | Meaning |
|---|---|
| `system_timestamp` | Date and time of the row from the computer's clock, in UTC |
| `sim_second` | Seconds since the start, without pauses |
| `active_intervention` | Names of the active interventions, joined with `\|`, or `NONE` |
| `total_tracks` | Aircraft in the scenario |
| `visible_tracks` | Aircraft not hidden by an intervention, even if they are outside the visible part of the map |
| `total_zones` | Zones that exist at that moment |
| `cumulative_clicks` | Mouse button presses in the participant window since the start |
| `cumulative_safety_alerts` | Clicks on the safety alert button since the start |

Every press of a mouse button counts, whichever button it is. A drag counts once, a double click twice, and a click on the alert button is both a click and an alert. Keys are not counted.

During a pause there are no rows, so `system_timestamp` has a gap while `sim_second` goes on without one.

### Events

`events.jsonl` has one line for each of these. Every line also has `time` (UTC, in milliseconds) and `sim_seconds` (time since the start, without pauses).

| `type` | Details |
|---|---|
| `click` | What was clicked, the position, the window size, and the aircraft or zone |
| `safety_alert` | |
| `field_edited` | Aircraft, field, old and new value |
| `zone_added`, `zone_edited`, `zone_deleted` | The zone, and for edits also how it was before |
| `signal_received` | The signal, who sent it, the state of the run, and which interventions it started or ended |
| `intervention_started`, `intervention_ended` | The intervention, what caused it (`time`, `duration` or `signal`) and the aircraft it applied to at that moment |
| `run_started`, `run_paused`, `run_resumed`, `run_ended` | |

The first line, `run_started`, also has the scenario name, the participant code and the software version.

## Match the data with audio and your model

All times in both files come from the clock of the computer that runs the simulation.

- **Audio:** find the click on **Start** in the recording, for example at 12.4 s. It matches the `time` of `run_started`. For any later event, its place in the recording is 12.4 s plus the difference between the two times. This also works across pauses. Use `time` or `system_timestamp` for this, not `sim_second`.
- **A model on the same computer** uses the same clock, so its times can be compared directly.
- **A model on another computer** has its own clock. The answer to every signal contains `time`, the moment the simulation received it. Save it beside your model's own time to see the difference between the two clocks.
- **A second mark** during a run: send a signal that no intervention uses, such as `SYNC`. It changes nothing and is recorded with its exact time.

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
npm run start:network
```

It then prints the address to use. Other computers can only send signals, not open any page. There is no password, so use this only on a network you trust. Windows may ask whether to allow the connection.

## If something goes wrong

| What you see | What to do |
|---|---|
| "Port 4400 is already in use" | The simulation is probably already running in another terminal. Use that one, or close it |
| **Participant window** says "Not connected" | Open or reload the participant window. A run goes on, and the window shows its current state again |
| **Last signal** says "not used by this scenario" | The name differs from the one in the scenario. Capital letters matter |
| The researcher window reports a problem with saving | Free some disk space. Lines are kept and saved as soon as it is possible again. Use **Export CSV** before you close the terminal |
| The terminal was closed, or the computer stopped, during a run | The run cannot continue. Everything up to that moment is in its folder |
| Aircraft seem to stand still | Raise the **Speed multiplier** in the editor |
