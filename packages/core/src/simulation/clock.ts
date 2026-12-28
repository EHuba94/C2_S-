/**
 * The run clock. It is plain data plus functions that take the current time, so it can be sent
 * between programs and tested without waiting. `nowMs` must come from a clock that never jumps,
 * such as `performance.now()`.
 */
export type RunStatus = 'ready' | 'running' | 'paused' | 'ended';

export interface RunClock {
  readonly status: RunStatus;
  readonly durationMs: number;
  /** Simulation time collected up to the last status change. */
  readonly elapsedMs: number;
  /** When the clock last began running. Only meaningful while running. */
  readonly runningSinceMs: number;
}

export const createClock = (durationSeconds: number): RunClock => ({
  status: 'ready',
  durationMs: durationSeconds * 1000,
  elapsedMs: 0,
  runningSinceMs: 0,
});

const elapsedMsAt = (clock: RunClock, nowMs: number): number =>
  clock.status === 'running'
    ? Math.min(clock.durationMs, clock.elapsedMs + Math.max(0, nowMs - clock.runningSinceMs))
    : clock.elapsedMs;

/** Simulation time in seconds, never beyond the scenario duration. */
export const secondsAt = (clock: RunClock, nowMs: number): number =>
  elapsedMsAt(clock, nowMs) / 1000;

/** Ends the run if its time is up. Call this regularly while running. */
export function updateClock(clock: RunClock, nowMs: number): RunClock {
  const elapsedMs = elapsedMsAt(clock, nowMs);
  return clock.status === 'running' && elapsedMs >= clock.durationMs
    ? { ...clock, status: 'ended', elapsedMs }
    : clock;
}

// A command that does not apply, such as pausing a run that has just ended, changes nothing.

/** Starts a new run, or continues a paused one. */
export const startClock = (clock: RunClock, nowMs: number): RunClock =>
  clock.status === 'ready' || clock.status === 'paused'
    ? { ...clock, status: 'running', runningSinceMs: nowMs }
    : clock;

export function pauseClock(clock: RunClock, nowMs: number): RunClock {
  const current = updateClock(clock, nowMs);
  return current.status === 'running'
    ? { ...current, status: 'paused', elapsedMs: elapsedMsAt(current, nowMs) }
    : current;
}

export const stopClock = (clock: RunClock, nowMs: number): RunClock =>
  clock.status === 'running' || clock.status === 'paused'
    ? { ...clock, status: 'ended', elapsedMs: elapsedMsAt(clock, nowMs) }
    : clock;
