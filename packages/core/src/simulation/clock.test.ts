import { describe, expect, it } from 'vitest';
import { createClock, pauseClock, secondsAt, startClock, stopClock, updateClock } from './clock';

const T0 = 5_000_000;
const at = (seconds: number) => T0 + seconds * 1000;

describe('run clock', () => {
  it('stands at zero until started', () => {
    expect(secondsAt(createClock(60), at(100))).toBe(0);
  });

  it('does not count time spent paused, over several pauses', () => {
    let clock = startClock(createClock(600), at(0));
    clock = pauseClock(clock, at(10));
    expect(secondsAt(clock, at(500))).toBe(10);
    clock = startClock(clock, at(500));
    expect(secondsAt(clock, at(505))).toBe(15);
    clock = pauseClock(clock, at(520));
    clock = startClock(clock, at(9000));
    expect(secondsAt(clock, at(9001))).toBe(31);
  });

  it('ends by itself exactly at the duration, even if checked late', () => {
    const clock = startClock(createClock(60), at(0));
    expect(updateClock(clock, at(59.999)).status).toBe('running');
    const ended = updateClock(clock, at(75));
    expect(ended.status).toBe('ended');
    expect(secondsAt(ended, at(1000))).toBe(60);
  });

  it('counts the duration in simulation time, not real time', () => {
    let clock = startClock(createClock(60), at(0));
    clock = startClock(pauseClock(clock, at(30)), at(1000));
    expect(updateClock(clock, at(1029)).status).toBe('running');
    expect(updateClock(clock, at(1030)).status).toBe('ended');
  });

  it('stops early while running or paused, and keeps the time', () => {
    const running = startClock(createClock(60), at(0));
    expect(stopClock(running, at(12))).toMatchObject({ status: 'ended', elapsedMs: 12_000 });
    const paused = pauseClock(running, at(8));
    expect(stopClock(paused, at(50))).toMatchObject({ status: 'ended', elapsedMs: 8_000 });
  });

  it('treats a pause that arrives after the end as ended', () => {
    const clock = startClock(createClock(60), at(0));
    expect(pauseClock(clock, at(61))).toMatchObject({ status: 'ended', elapsedMs: 60_000 });
  });

  it('ignores commands that do not apply', () => {
    const ready = createClock(60);
    expect(pauseClock(ready, at(1))).toBe(ready);
    expect(stopClock(ready, at(1))).toBe(ready);
    const running = startClock(ready, at(0));
    expect(startClock(running, at(5))).toBe(running);
    const ended = stopClock(running, at(5));
    expect(startClock(ended, at(6))).toBe(ended);
    expect(pauseClock(ended, at(6))).toBe(ended);
  });
});
