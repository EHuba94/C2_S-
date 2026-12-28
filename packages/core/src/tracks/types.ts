export const AIRCRAFT_TYPES = ['Commercial', 'Helicopter', 'Fighter Jet'] as const;
export type AircraftType = (typeof AIRCRAFT_TYPES)[number];
