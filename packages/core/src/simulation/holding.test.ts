import { describe, expect, it } from 'vitest';
import { bearing, destination, distanceNm } from './geo';
import { holdingPoseAt } from './holding';

const headingGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('geo', () => {
  it('measures one degree of latitude as about 60 nm', () => {
    expect(distanceNm({ lon: 10, lat: 40 }, { lon: 10, lat: 41 })).toBeCloseTo(60.04, 1);
  });

  it('round-trips destination with distance and bearing, also across the date line', () => {
    for (const lon of [15, 179.9]) {
      const from = { lon, lat: 42 };
      const to = destination(from, 70, 50);
      expect(distanceNm(from, to)).toBeCloseTo(50, 6);
      expect(headingGap(bearing(from, to), 70)).toBeLessThan(1e-6);
      expect(Math.abs(to.lon)).toBeLessThanOrEqual(180);
    }
  });
});

describe('holdingPoseAt', () => {
  const entry = { lon: 15, lat: 42, heading: 300 };
  const period = (2 * Math.PI * 3) / 400;

  it('starts exactly at the entry point and heading', () => {
    const pose = holdingPoseAt(entry, 400, 3, 0);
    expect(distanceNm(entry, pose)).toBeLessThan(1e-6);
    expect(headingGap(pose.heading, 300)).toBeLessThan(1e-6);
  });

  it('moves forward at the given speed and turns right', () => {
    const second = 1 / 3600;
    const pose = holdingPoseAt(entry, 400, 3, second);
    expect(distanceNm(entry, pose)).toBeCloseTo(400 * second, 4);
    expect(headingGap(bearing(entry, pose), 300)).toBeLessThan(2);
    expect(((pose.heading - 300 + 540) % 360) - 180).toBeGreaterThan(0);
  });

  it('returns to the entry point after one full circle', () => {
    const pose = holdingPoseAt(entry, 400, 3, period);
    expect(distanceNm(entry, pose)).toBeLessThan(1e-6);
  });
});
