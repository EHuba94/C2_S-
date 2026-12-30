import {
  activeRules,
  applyAction,
  applySignal,
  applyTime,
  createClock,
  createLiveState,
  nextChangeAt,
  NO_INTERVENTIONS,
  pauseClock,
  secondsAt,
  startClock,
  stopClock,
  TimeSeries,
  updateClock,
  visualsOf,
  type EventDetails,
  type EventType,
  type LiveState,
  type ParticipantView,
  type Signal,
  type SignalResult,
  type Step,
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
  /** What the participant sees now. It is a new object after every change. */
  view: ParticipantView;
  private interventions = NO_INTERVENTIONS;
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
    this.view = { live: createLiveState(scenario), visuals: {} };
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
    // Written before anything that is due at second 0.
    if (isFirstStart) this.writeEvent('run_started', this.time.wall(), 0, this.startDetails);
    else this.record('run_resumed');
    this.advance();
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

  /** Names of the active rules, in the order of the scenario. */
  get activeInterventions(): string[] {
    return activeRules(this.scenario.rules, this.interventions).map(({ name }) => name);
  }

  /**
   * Applies and records a signal from the workload model. It has an effect only while the run is
   * going, and is not recorded before the start or after the end.
   */
  signal({ signal, source }: Signal): SignalResult {
    this.advance();
    const run = this.clock.status;
    const { seconds } = this;
    const step =
      run === 'running'
        ? applySignal(this.scenario.rules, this.interventions, signal, seconds)
        : { state: this.interventions, transitions: [] };
    const names = (change: 'started' | 'ended') =>
      step.transitions.filter((item) => item.change === change).map(({ rule }) => rule.name);
    const result = { run, started: names('started'), ended: names('ended') };
    const wallTimeMs = this.time.wall();
    if (run !== 'ended') {
      this.writeEvent('signal_received', wallTimeMs, seconds, { signal, source, ...result });
    }
    this.intervene(step, wallTimeMs, seconds);
    return result;
  }

  /** Applies and records what the participant did. Input counts only while the run is going. */
  handle(action: ParticipantAction): void {
    this.advance();
    if (this.clock.status !== 'running') return;
    if (action.type === 'click') {
      const { type, ...details } = action;
      const callsign = this.view.live.fields[action.aircraftId ?? '']?.callsign;
      return this.record(type, { ...details, callsign });
    }
    if (action.type === 'safety_alert') return this.record(action.type);
    const change = applyAction(this.view.live, action, this.scenario.editableFields);
    if (!change) return;
    this.record(change.event.type, change.event.details);
    this.updateView(change.state);
  }

  record(type: EventType, details: EventDetails = {}): void {
    this.advance();
    this.writeEvent(type, this.time.wall(), this.seconds, details);
  }

  /**
   * Writes all rows and applies all interventions that are due, in order, and ends the run when
   * its time is up. Call this often.
   */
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
    for (;;) {
      const change = nextChangeAt(this.scenario.rules, this.interventions);
      if (Math.min(change, this.nextSecond) > seconds) break;
      // A row shows the state after everything that happens at its second.
      if (change <= this.nextSecond) {
        const step = applyTime(this.scenario.rules, this.interventions, change);
        this.intervene(step, wallTimeAt(change), change);
      } else {
        this.writeRow(this.nextSecond, wallTimeAt(this.nextSecond));
        this.nextSecond++;
      }
    }
    this.clock = updateClock(clock, now);
    if (this.clock.status === 'ended') {
      this.writeEvent('run_ended', wallTimeAt(seconds), seconds, { reason: 'completed' });
    }
  }

  private intervene({ state, transitions }: Step, wallTimeMs: number, seconds: number): void {
    if (transitions.length === 0) return;
    this.interventions = state;
    this.updateView(this.view.live);
    for (const { rule, change, by } of transitions) {
      const affected = Object.keys(visualsOf([rule], this.view.live.fields));
      this.writeEvent(`intervention_${change}`, wallTimeMs, seconds, {
        intervention: rule.name,
        by,
        aircraftIds: affected,
      });
    }
  }

  /** Rules look at current values, so an edit can bring an aircraft under a rule or free it. */
  private updateView(live: LiveState): void {
    const active = activeRules(this.scenario.rules, this.interventions);
    this.view = { live, visuals: visualsOf(active, live.fields) };
  }

  private writeRow(second: number, wallTimeMs: number): void {
    this.output?.addRows(this.series.row({ second, wallTimeMs, state: this.snapshot() }));
  }

  private writeEvent(
    type: EventType,
    wallTimeMs: number,
    seconds: number,
    details: EventDetails,
  ): void {
    if (!this.output) return;
    this.series.count(type);
    const event = {
      time: new Date(wallTimeMs).toISOString(),
      sim_seconds: Math.round(seconds * 1000) / 1000,
      type,
      ...details,
    };
    this.output.addEvent(`${JSON.stringify(event)}\n`);
  }

  private snapshot(): RunSnapshot {
    const { live, visuals } = this.view;
    const totalTracks = this.scenario.aircraft.length;
    const hidden = Object.values(visuals).filter((visual) => visual.hidden).length;
    return {
      activeInterventions: this.activeInterventions,
      totalTracks,
      visibleTracks: totalTracks - hidden,
      totalZones: live.zones.length,
    };
  }
}
