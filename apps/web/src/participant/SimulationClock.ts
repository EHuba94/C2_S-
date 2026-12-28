import type { RunStatus } from '@c2/core';

/** Differences below this are normal message delay. Following them would make aircraft jitter. */
const TOLERANCE_SECONDS = 0.1;

/** Follows the server's run clock and fills in the time between its messages. */
export class SimulationClock {
  status: RunStatus = 'ready';
  private seconds = 0;
  private sinceMs = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  read(): number {
    return this.status === 'running'
      ? this.seconds + (this.now() - this.sinceMs) / 1000
      : this.seconds;
  }

  sync(status: RunStatus, seconds: number): void {
    const keepOwnTime =
      status === 'running' &&
      this.status === 'running' &&
      Math.abs(seconds - this.read()) < TOLERANCE_SECONDS;
    if (keepOwnTime) return;
    this.status = status;
    this.seconds = seconds;
    this.sinceMs = this.now();
  }
}
