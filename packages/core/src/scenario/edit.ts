import type { LonLat } from '../simulation/geo';
import type { Aircraft, Scenario } from './scenario';
import { SCENARIO_VERSION } from './scenario';
import type { Zone } from './zones';

/** Changes a researcher can make to a scenario. Each function returns a new scenario. */

export const newScenario = (map: Pick<Scenario['map'], 'center' | 'zoom'>): Scenario => ({
  version: SCENARIO_VERSION,
  name: 'New scenario',
  durationSeconds: 600,
  movementSpeedup: 1,
  map: { style: 'clean', participantCanMove: true, ...map },
  labelFields: ['callsign', 'speed', 'altitude'],
  editableFields: ['speed', 'altitude', 'targetAltitude'],
  aircraft: [],
  zones: [],
  rules: [],
});

/** The first unused callsign after the given one, such as CIV102 after CIV101. */
export function nextCallsign(callsign: string, { aircraft }: Pick<Scenario, 'aircraft'>): string {
  const used = new Set(aircraft.map(({ fields }) => fields.callsign));
  const [, name = '', digits = ''] = /^(.*?)(\d*)$/.exec(callsign)!;
  for (let number = Number(digits || 1) + 1; ; number++) {
    const next = name + String(number).padStart(digits.length, '0');
    if (!used.has(next)) return next;
  }
}

export const addAircraft = (scenario: Scenario, id: string): Scenario => ({
  ...scenario,
  aircraft: [
    ...scenario.aircraft,
    {
      id,
      fields: {
        callsign: nextCallsign('TRK000', scenario),
        type: 'Commercial',
        speed: 450,
        altitude: 30_000,
        targetAltitude: null,
        destination: '',
        eta: '',
      },
      route: [],
      holdingRadiusNm: 10,
    },
  ],
});

export const moveRoute = (route: readonly LonLat[], by: LonLat): LonLat[] =>
  route.map(({ lon, lat }) => ({ lon: lon + by.lon, lat: lat + by.lat }));

/** Adds a copy after the original, with the next callsign and a shifted route. */
export function duplicateAircraft(
  scenario: Scenario,
  id: string,
  copyId: string,
  shift: LonLat,
): Scenario {
  const aircraft = scenario.aircraft.flatMap((original): Aircraft[] => {
    if (original.id !== id) return [original];
    const callsign = nextCallsign(original.fields.callsign, scenario);
    return [
      original,
      {
        ...original,
        id: copyId,
        fields: { ...original.fields, callsign },
        route: moveRoute(original.route, shift),
      },
    ];
  });
  return { ...scenario, aircraft };
}

export const updateAircraft = (
  scenario: Scenario,
  id: string,
  change: (aircraft: Aircraft) => Partial<Aircraft>,
): Scenario => ({
  ...scenario,
  aircraft: scenario.aircraft.map((item) => (item.id === id ? { ...item, ...change(item) } : item)),
});

export const removeAircraft = (scenario: Scenario, id: string): Scenario => ({
  ...scenario,
  aircraft: scenario.aircraft.filter((item) => item.id !== id),
});

// The zone functions also work on the state of a run, which holds zones but is not a scenario.
interface HasZones {
  readonly zones: readonly Zone[];
}

export const addZone = <T extends HasZones>(scenario: T, id: string, shape: Zone['shape']): T => {
  const names = new Set(scenario.zones.map(({ name }) => name));
  let number = scenario.zones.length + 1;
  while (names.has(`Zone ${number}`)) number++;
  const zone: Zone = { id, name: `Zone ${number}`, color: '#ffb000', shape };
  return { ...scenario, zones: [...scenario.zones, zone] };
};

export const updateZone = <T extends HasZones>(
  scenario: T,
  id: string,
  change: Partial<Zone>,
): T => ({
  ...scenario,
  zones: scenario.zones.map((zone) => (zone.id === id ? { ...zone, ...change } : zone)),
});

export const removeZone = <T extends HasZones>(scenario: T, id: string): T => ({
  ...scenario,
  zones: scenario.zones.filter((zone) => zone.id !== id),
});
