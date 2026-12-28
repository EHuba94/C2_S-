import { describe, expect, it } from 'vitest';
import demo from '../../../../data/scenarios/demo.json';
import { parseScenario } from '../scenario/scenario';
import { createFlight, positionAt } from './flight';
import { distanceNm } from './geo';

const load = () => {
  const result = parseScenario(demo);
  if (!result.ok) throw new Error(result.problems.join('\n'));
  return result.scenario;
};
const headingGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

const scenario = load();
const flights = scenario.aircraft.map((aircraft) => ({
  aircraft,
  flight: createFlight(aircraft, scenario.movementSpeedup),
}));
const arrivalSecond = (flight: ReturnType<typeof createFlight>) =>
  (flight.routeNm / flight.speedKt) * 3600;

describe.each(flights)('positionAt for $aircraft.fields.callsign', ({ aircraft, flight }) => {
  it('starts at the first waypoint and passes through every other one on time', () => {
    let flownNm = 0;
    aircraft.route.forEach((waypoint, i) => {
      if (i > 0) flownNm += distanceNm(aircraft.route[i - 1]!, waypoint);
      const pose = positionAt(flight, (flownNm / flight.speedKt) * 3600);
      expect(distanceNm(pose, waypoint)).toBeLessThan(1e-6);
    });
  });

  it('never jumps: every tenth of a second covers the distance set by its speed', () => {
    const expected = flight.speedKt / 36_000;
    let previous = positionAt(flight, 0);
    for (let tick = 1; tick <= (arrivalSecond(flight) + 600) * 10; tick++) {
      const pose = positionAt(flight, tick / 10);
      const moved = distanceNm(previous, pose);
      // Cutting a corner at a waypoint makes one step shorter, but never longer.
      if (moved > expected * 1.001) throw new Error(`Jumped ${moved} nm at ${tick / 10} s`);
      previous = pose;
    }
  });

  it('turns gradually, also at waypoints and when entering the holding circle', () => {
    let previous = positionAt(flight, 0);
    for (let step = 1; step <= (arrivalSecond(flight) + 60) * 50; step++) {
      const pose = positionAt(flight, step / 50);
      // Half a turn, at most 180 degrees, within one second.
      expect(headingGap(previous.heading, pose.heading)).toBeLessThan(90 / 50 + 0.5);
      previous = pose;
    }
  });

  it('enters the holding circle without a jump or a sudden turn', () => {
    const arrival = arrivalSecond(flight);
    const before = positionAt(flight, arrival - 0.001);
    const after = positionAt(flight, arrival + 0.001);
    expect(distanceNm(before, after)).toBeCloseTo((flight.speedKt * 0.002) / 3600, 5);
    expect(headingGap(before.heading, after.heading)).toBeLessThan(0.1);
  });

  it('keeps circling after the route ends and stays near the last waypoint', () => {
    const last = aircraft.route.at(-1)!;
    const seconds = Array.from({ length: 500 }, (_, i) => arrivalSecond(flight) + i * 7);
    const distances = seconds.map((s) => distanceNm(positionAt(flight, s), last));
    const diameter = 2 * aircraft.holdingRadiusNm;
    expect(Math.max(...distances)).toBeLessThanOrEqual(diameter * 1.001);
    expect(Math.max(...distances)).toBeGreaterThan(diameter * 0.95);
  });
});

describe('reproducibility', () => {
  const times = Array.from({ length: 1000 }, (_, i) => i * 3.7);

  it('gives exactly the same positions when a scenario is loaded again', () => {
    const again = load().aircraft.map((a) => createFlight(a, scenario.movementSpeedup));
    flights.forEach(({ flight }, i) => {
      for (const t of times) expect(positionAt(again[i]!, t)).toEqual(positionAt(flight, t));
    });
  });

  it('does not depend on which times were asked for before', () => {
    const [{ flight }] = flights as [(typeof flights)[0]];
    const forward = times.map((t) => positionAt(flight, t));
    const backward = times.toReversed().map((t) => positionAt(flight, t));
    expect(backward.toReversed()).toEqual(forward);
  });

  it('is not affected by later edits to the displayed fields', () => {
    const aircraft = load().aircraft[0]!;
    const flight = createFlight(aircraft, 1);
    const before = times.map((t) => positionAt(flight, t));
    Object.assign(aircraft.fields, { speed: 999, altitude: 1 });
    expect(times.map((t) => positionAt(flight, t))).toEqual(before);
  });
});

it('follows the heading change along a long leg', () => {
  const flight = createFlight(
    {
      fields: { ...scenario.aircraft[0]!.fields, speed: 600 },
      route: [
        { lon: -30, lat: 50 },
        { lon: 30, lat: 50 },
      ],
      holdingRadiusNm: 5,
    },
    1,
  );
  const middle = positionAt(flight, arrivalSecond(flight) / 2);
  expect(middle.lon).toBeCloseTo(0, 6);
  expect(middle.lat).toBeGreaterThan(50);
  expect(headingGap(middle.heading, 90)).toBeLessThan(1e-6);
});

describe('movement speedup', () => {
  const [aircraft] = scenario.aircraft as [(typeof scenario.aircraft)[0]];

  it('reaches every place proportionally sooner', () => {
    const real = createFlight(aircraft, 1);
    const fast = createFlight(aircraft, 20);
    for (const t of [0, 30, 100, 5000]) {
      expect(distanceNm(positionAt(fast, t), positionAt(real, t * 20))).toBeLessThan(1e-6);
    }
  });

  it('keeps old scenario files at their true speed', () => {
    const result = parseScenario({ ...demo, movementSpeedup: undefined });
    expect(result.ok && result.scenario.movementSpeedup).toBe(1);
  });
});
