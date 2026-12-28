import { expect, it } from 'vitest';
import { cumulative, instantaneous, snapshot } from './columns';
import { TimeSeries } from './TimeSeries';

const state = { activeInterventions: [], totalTracks: 3, visibleTracks: 2, totalZones: 1 };
const row = (second: number) => ({ second, wallTimeMs: Date.UTC(2026, 0, 2, 3, 4, second), state });

it('writes exactly the eight columns required by the PRD, in order', () => {
  expect(new TimeSeries().header()).toBe(
    'system_timestamp,sim_second,active_intervention,total_tracks,visible_tracks,total_zones,' +
      'cumulative_clicks,cumulative_safety_alerts\n',
  );
});

it('writes a row, with NONE when no intervention is active', () => {
  const series = new TimeSeries();
  series.count('click');
  series.count('click');
  series.count('safety_alert');
  expect(series.row(row(5))).toBe('2026-01-02T03:04:05.000Z,5,NONE,3,2,1,2,1\n');
});

it('joins the names of overlapping interventions', () => {
  const overlapping = { ...state, activeInterventions: ['DECLUTTER', 'HIGHLIGHT'] };
  expect(new TimeSeries().row({ ...row(0), state: overlapping })).toContain(
    ',DECLUTTER|HIGHLIGHT,',
  );
});

it('supports totals, per-second counts and snapshots in new columns', () => {
  const series = new TimeSeries([
    cumulative('all', 'click'),
    instantaneous('new', 'click'),
    snapshot('text', () => 'a "b", c'),
  ]);
  series.count('click');
  series.count('click');
  expect(series.row(row(0))).toBe('2,2,"a ""b"", c"\n');
  series.count('click');
  expect(series.row(row(1))).toMatch(/^3,1,/);
  expect(series.row(row(2))).toMatch(/^3,0,/);
});
