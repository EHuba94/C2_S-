import { expect, it } from 'vitest';
import { SimulationClock } from './SimulationClock';

it('runs between messages, ignores small delays and follows large differences', () => {
  let ms = 0;
  const clock = new SimulationClock(() => ms);
  clock.sync('running', 0);
  ms = 1000;
  clock.sync('running', 0.97);
  expect(clock.read()).toBe(1);
  ms = 2000;
  clock.sync('running', 5);
  expect(clock.read()).toBe(5);
});

it('stands still while paused and shows exactly the time of the server', () => {
  let ms = 0;
  const clock = new SimulationClock(() => ms);
  clock.sync('running', 0);
  ms = 1000;
  clock.sync('paused', 0.98);
  ms = 9000;
  expect(clock.read()).toBe(0.98);
  clock.sync('running', 0.98);
  ms = 9500;
  expect(clock.read()).toBeCloseTo(1.48);
});
