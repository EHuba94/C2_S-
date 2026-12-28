import { expect, it } from 'vitest';
import { summarize } from './stats';

it('accepts a steady 60 Hz run', () => {
  const stats = summarize(Array(600).fill(1000 / 60), Array(600).fill(2));
  expect(stats.fps).toBeCloseTo(60);
  expect(stats).toMatchObject({ latePercent: 0, workMs: 2, smooth: true });
});

it('rejects a run whose average is fine but which stutters', () => {
  const intervals = [...Array(970).fill(16), ...Array(30).fill(34)];
  const stats = summarize(intervals, [1]);
  expect(stats.fps).toBeGreaterThan(58);
  expect(stats.latePercent).toBeCloseTo(3);
  expect(stats.p99Ms).toBe(34);
  expect(stats.smooth).toBe(false);
});

it('rejects a steady 30 Hz run', () => {
  expect(summarize(Array(300).fill(1000 / 30), [1]).smooth).toBe(false);
});
