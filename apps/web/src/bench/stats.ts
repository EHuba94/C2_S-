export interface FrameStats {
  fps: number;
  p99Ms: number;
  longestMs: number;
  /** Share of frames that took longer than 25 ms, meaning at least one 60 Hz refresh was missed. */
  latePercent: number;
  /** Average time spent computing and placing the aircraft in each frame. */
  workMs: number;
  smooth: boolean;
}

const LATE_MS = 25;

export function summarize(intervals: readonly number[], work: readonly number[]): FrameStats {
  if (intervals.length === 0) throw new Error('No frames were recorded');
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
  const sorted = [...intervals].sort((a, b) => a - b);
  const fps = (1000 * intervals.length) / sum(intervals);
  const latePercent = (100 * intervals.filter((ms) => ms > LATE_MS).length) / intervals.length;
  return {
    fps,
    p99Ms: sorted[Math.ceil(sorted.length * 0.99) - 1]!,
    longestMs: sorted.at(-1)!,
    latePercent,
    workMs: sum(work) / work.length,
    smooth: fps >= 58 && latePercent < 1,
  };
}
