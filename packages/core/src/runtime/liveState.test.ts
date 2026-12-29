import { expect, it } from 'vitest';
import demo from '../../../../data/scenarios/demo.json';
import { parseFieldText } from '../scenario/fieldText';
import { parseScenario } from '../scenario/scenario';
import { applyAction, createLiveState, createZone } from './liveState';

const parsed = parseScenario(demo);
if (!parsed.ok) throw new Error('The demo scenario is invalid');
const { scenario } = parsed;
const state = createLiveState(scenario);
const edit = (field: 'speed' | 'callsign' | 'targetAltitude', value: string | number | null) =>
  applyAction(state, { type: 'edit_field', aircraftId: 'a1', field, value }, [
    'speed',
    'targetAltitude',
  ]);

it('edits a permitted field and records the old and new value', () => {
  const change = edit('speed', 300)!;
  expect(change.state.fields.a1).toEqual({ ...state.fields.a1, speed: 300 });
  expect(change.state.fields.a2).toBe(state.fields.a2);
  expect(change.event.details).toMatchObject({ callsign: 'CIV101', from: 450, to: 300 });
  expect(state.fields.a1!.speed).toBe(450);
  expect(edit('targetAltitude', null)!.state.fields.a1!.targetAltitude).toBeNull();
});

it('refuses fields that are not permitted, values that are not valid, and no change', () => {
  expect(edit('callsign', 'OTHER')).toBeNull();
  expect(edit('speed', -5)).toBeNull();
  expect(edit('speed', 'fast')).toBeNull();
  expect(edit('speed', null)).toBeNull();
  expect(edit('speed', 450)).toBeNull();
  const unknown = { type: 'edit_field', aircraftId: 'x', field: 'speed', value: 1 } as const;
  expect(applyAction(state, unknown, ['speed'])).toBeNull();
});

it('adds, edits and deletes zones', () => {
  const [first] = state.zones;
  const zone = createZone(state, 'new', first!.shape);
  expect(zone.name).toBe('Zone 2');
  const added = applyAction(state, { type: 'add_zone', zone }, [])!.state;
  expect(added.zones.map(({ id }) => id)).toEqual([first!.id, 'new']);
  expect(applyAction(added, { type: 'add_zone', zone }, [])).toBeNull();
  const renamed = { ...zone, name: 'Fuel' };
  const edited = applyAction(added, { type: 'edit_zone', zone: renamed }, [])!.state;
  expect(edited.zones[1]).toEqual(renamed);
  expect(applyAction(edited, { type: 'edit_zone', zone: renamed }, [])).toBeNull();
  const deleted = applyAction(edited, { type: 'delete_zone', zoneId: 'new' }, [])!.state;
  expect(deleted.zones).toEqual(state.zones);
  expect(applyAction(deleted, { type: 'edit_zone', zone }, [])).toBeNull();
  expect(applyAction(deleted, { type: 'delete_zone', zoneId: 'new' }, [])).toBeNull();
});

it('reads typed values', () => {
  expect(parseFieldText('speed', ' 320 ')).toEqual({ ok: true, value: 320 });
  expect(parseFieldText('targetAltitude', ' ')).toEqual({ ok: true, value: null });
  expect(parseFieldText('destination', '')).toEqual({ ok: true, value: '' });
  expect(parseFieldText('speed', '')).toMatchObject({ ok: false });
  expect(parseFieldText('speed', '3o0')).toMatchObject({ ok: false });
  expect(parseFieldText('altitude', '-1')).toMatchObject({ ok: false });
  expect(parseFieldText('callsign', ' ')).toMatchObject({ ok: false });
});
