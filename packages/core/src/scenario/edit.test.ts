import { describe, expect, it } from 'vitest';
import demo from '../../../../data/scenarios/demo.json';
import { distanceNm } from '../simulation/geo';
import { createFlight, positionAt } from '../simulation/flight';
import { holdingLine, routeLine } from '../simulation/path';
import {
  addAircraft,
  addZone,
  duplicateAircraft,
  newScenario,
  nextCallsign,
  removeZone,
  updateAircraft,
} from './edit';
import { parseScenario, type Scenario } from './scenario';
import { shapeFromOutline, zoneOutline, type ZoneShape } from './zoneOutline';

const result = parseScenario(demo);
if (!result.ok) throw new Error('The demo scenario is invalid');
const scenario: Scenario = result.scenario;
const view = { center: { lon: 15, lat: 42 }, zoom: 6 };

describe('editing', () => {
  it('starts from a valid scenario', () => {
    expect(parseScenario(newScenario(view)).ok).toBe(true);
  });

  it.each([
    ['CIV101', 'CIV102'],
    ['HELO7', 'HELO8'],
    ['EAGLE', 'EAGLE2'],
    ['A099', 'A100'],
    ['7', '8'],
  ])('names the copy of %s %s', (callsign, next) => {
    expect(nextCallsign(callsign, scenario)).toBe(next);
  });

  it('duplicates an aircraft many times without repeating a callsign or id', () => {
    let copies = scenario;
    for (let i = 0; i < 30; i++) {
      copies = duplicateAircraft(copies, 'a1', `copy${i}`, { lon: 0.1, lat: -0.1 });
    }
    expect(copies.aircraft).toHaveLength(33);
    expect(new Set(copies.aircraft.map(({ fields }) => fields.callsign)).size).toBe(33);
    expect(parseScenario(copies).ok).toBe(true);
    expect(copies.aircraft[1]!.route[0]!.lon).toBeCloseTo(
      scenario.aircraft[0]!.route[0]!.lon + 0.1,
    );
    expect(copies.aircraft[0]).toEqual(scenario.aircraft[0]);
  });

  it('asks for waypoints when a new aircraft has none', () => {
    const added = addAircraft(scenario, 'new');
    const parsed = parseScenario(added);
    expect(parsed.ok ? [] : parsed.problems).toEqual([
      expect.stringMatching(/^aircraft\[4\]\.route:/),
    ]);
    const route = scenario.aircraft[0]!.route;
    expect(parseScenario(updateAircraft(added, 'new', () => ({ route }))).ok).toBe(true);
  });

  it('gives zones different names, also after one was deleted', () => {
    const shape = scenario.zones[0]!.shape;
    let edited = addZone(addZone(newScenario(view), 'a', shape), 'b', shape);
    edited = addZone(removeZone(edited, 'a'), 'c', shape);
    const names = edited.zones.map(({ name }) => name);
    expect(new Set(names).size).toBe(2);
  });
});

describe('zone outlines', () => {
  it.each<ZoneShape>([
    { kind: 'circle', center: { lon: 15, lat: 42 }, radiusNm: 20 },
    { kind: 'rectangle', southWest: { lon: 14, lat: 41 }, northEast: { lon: 16, lat: 42 } },
    {
      kind: 'polygon',
      corners: [
        { lon: 14, lat: 41 },
        { lon: 16, lat: 41 },
        { lon: 15, lat: 43 },
      ],
    },
  ])('survive being drawn and read back: $kind', (shape) => {
    const outline = zoneOutline(shape);
    expect(outline[0]).toEqual(outline.at(-1));
    const back = shapeFromOutline(shape.kind, outline);
    if (shape.kind === 'circle' && back.kind === 'circle') {
      expect(distanceNm(back.center, shape.center)).toBeLessThan(0.1);
      expect(back.radiusNm).toBeCloseTo(shape.radiusNm, 1);
    } else {
      expect(back).toEqual(shape);
    }
  });
});

describe('route lines', () => {
  it('match where the aircraft really flies', () => {
    const flight = createFlight(scenario.aircraft[0]!, 20);
    const nearest = (points: { lon: number; lat: number }[], second: number) =>
      Math.min(...points.map((point) => distanceNm(point, positionAt(flight, second))));
    const arrival = (flight.routeNm / flight.speedKt) * 3600;
    for (let s = 0; s < arrival; s += 5) expect(nearest(routeLine(flight), s)).toBeLessThan(10.1);
    for (let s = arrival; s < arrival + 60; s += 5) {
      expect(nearest(holdingLine(flight), s)).toBeLessThan(1);
    }
  });

  it('do not jump across the map at 180 degrees', () => {
    const route = [
      { lon: 178, lat: 10 },
      { lon: -178, lat: 12 },
    ];
    const flight = createFlight({ ...scenario.aircraft[0]!, route }, 1);
    const line = [...routeLine(flight)];
    line.slice(1).forEach(({ lon }, i) => expect(Math.abs(lon - line[i]!.lon)).toBeLessThan(5));
  });
});

it('drops corners that repeat the one before, as freehand drawing produces', () => {
  const [a, b, c] = [
    { lon: 1, lat: 1 },
    { lon: 2, lat: 1 },
    { lon: 2, lat: 2 },
  ];
  expect(shapeFromOutline('polygon', [a, a, a, b, c, c, a])).toEqual({
    kind: 'polygon',
    corners: [a, b, c],
  });
});
