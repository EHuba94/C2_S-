import {
  applyAction,
  createClock,
  createLiveState,
  pauseClock,
  secondsAt,
  startClock,
  stopClock,
  TimeSeries,
  updateClock,
  type EventDetails,
  type EventType,
  type LiveState,
  type ParticipantAction,
  type RunClock,
  type RunSnapshot,
  type Scenario,
} from '@c2/core';

export interface TimeSource {
  /** Milliseconds from a clock that never jumps. */
  now(): number;
  /** Milliseconds of real time, as shown on a wall clock. */
  wall(): number;
}

export interface RunOutput {
  /** Adds text to the one-row-per-second table. */
  addRows(text: string): void;
  /** Adds one line to the event file. */
  addEvent(text: string): void;
}

/**
 * One experiment run. Every method first writes the rows that are already due, so an event is
 * never counted in a second that had passed before it happened.
 */
export class Run {
  /** What the participant has changed so far. */
  live: LiveState;
  private clock: RunClock;
  private nextSecond = 0;
  private output: RunOutput | null = null;
  private readonly series = new TimeSeries();

  constructor(
    private readonly scenario: Scenario,
    private readonly time: TimeSource,
    private readonly openOutput: (startedAt: Date) => RunOutput,
    private readonly startDetails: EventDetails = {},
  ) {
    this.clock = createClock(scenario.durationSeconds);
    this.live = createLiveState(scenario);
  }

  get status() {
    return this.clock.status;
  }

  get seconds() {
    return secondsAt(this.clock, this.time.now());
  }

  /** Starts the run, or continues it after a pause. */
  start(): void {
    const started = startClock(this.clock, this.time.now());
    if (started === this.clock) return;
    const isFirstStart = this.output === null;
    if (isFirstStart) {
      this.output = this.openOutput(new Date(this.time.wall()));
      this.output.addRows(this.series.header());
    }
    this.clock = started;
    if (isFirstStart) this.record('run_started', this.startDetails);
    else this.record('run_resumed');
  }

  pause(): void {
    this.advance();
    const paused = pauseClock(this.clock, this.time.now());
    if (paused === this.clock) return;
    this.clock = paused;
    this.record('run_paused');
  }

  stop(): void {
    this.advance();
    const stopped = stopClock(this.clock, this.time.now());
    if (stopped === this.clock) return;
    this.clock = stopped;
    this.record('run_ended', { reason: 'stopped' });
  }

  /** Applies and records what the participant did. Input counts only while the run is going. */
  handle(action: ParticipantAction): void {
    this.advance();
    if (this.clock.status !== 'running') return;
    if (action.type === 'click') {
      const { type, ...details } = action;
      const callsign = this.live.fields[action.aircraftId ?? '']?.callsign;
      return this.record(type, { ...details, callsign });
    }
    if (action.type === 'safety_alert') return this.record(action.type);
    const change = applyAction(this.live, action, this.scenario.editableFields);
    if (!change) return;
    this.live = change.state;
    this.record(change.event.type, change.event.details);
  }

  record(type: EventType, details: EventDetails = {}): void {
    this.advance();
    this.writeEvent(type, this.time.wall(), details);
  }

  /** Writes all rows that are due and ends the run when its time is up. Call this often. */
  advance(): void {
    const clock = this.clock;
    if (clock.status !== 'running') return;
    const now = this.time.now();
    // If the computer stalled, each late row still gets the time at which it was due.
    const wallTimeAt = (second: number) => {
      const dueMs = clock.runningSinceMs + second * 1000 - clock.elapsedMs;
      return this.time.wall() - (now - dueMs);
    };
    const seconds = secondsAt(clock, now);
    for (; this.nextSecond <= seconds; this.nextSecond++) {
      this.output?.addRows(
        this.series.row({
          second: this.nextSecond,
          wallTimeMs: wallTimeAt(this.nextSecond),
          state: this.snapshot(),
        }),
      );
    }
    this.clock = updateClock(clock, now);
    if (this.clock.status === 'ended') {
      this.writeEvent('run_ended', wallTimeAt(seconds), { reason: 'completed' });
    }
  }

  private writeEvent(type: EventType, wallTimeMs: number, details: EventDetails): void {
    this.series.count(type);
    const event = {
      time: new Date(wallTimeMs).toISOString(),
      sim_seconds: Math.round(this.seconds * 1000) / 1000,
      type,
      ...details,
    };
    this.output?.addEvent(`${JSON.stringify(event)}\n`);
  }

  private snapshot(): RunSnapshot {
    return {
      activeInterventions: [],
      totalTracks: this.scenario.aircraft.length,
      visibleTracks: this.scenario.aircraft.length,
      totalZones: this.live.zones.length,
    };
  }
}
