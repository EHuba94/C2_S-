import { COLUMNS } from '@c2/core';

interface LoggedEvent {
  time: string;
  sim_seconds: number;
  type: string;
  intervention?: string;
  reason?: string;
}

export interface RunCheck {
  /** What is wrong with the files, in plain words. Empty if all is well. */
  problems: string[];
  rows: number;
  events: number;
  pauses: number;
  /** Largest difference between a row's time and the time at which it was due. */
  maxTimingErrorMs: number;
}

/** Larger differences mean that the computer's clock was changed during the run. */
const MAX_TIMING_ERROR_MS = 50;
const MAX_PROBLEMS = 10;

/** Compares the table of a finished run with its event file, which is written separately. */
export function checkRun(csv: string, eventLines: string, durationSeconds: number): RunCheck {
  const problems: string[] = [];
  const [header, ...lines] = csv.trimEnd().split('\n');
  const rows = lines.map((line) => line.split(','));
  const events = eventLines
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as LoggedEvent);
  const ofType = (...types: string[]) => events.filter(({ type }) => types.includes(type));

  if (header !== COLUMNS.map(({ name }) => name).join(',')) {
    problems.push('The columns are not the ones this version writes');
  }
  const end = events.at(-1);
  if (end?.type !== 'run_ended') problems.push('The run was cut off before it ended');
  else {
    const expected = Math.floor(end.reason === 'completed' ? durationSeconds : end.sim_seconds) + 1;
    if (rows.length !== expected) {
      problems.push(`There are ${rows.length} rows instead of ${expected}`);
    }
  }

  const clockStarts = ofType('run_started', 'run_resumed');
  const clicks = ofType('click');
  const alerts = ofType('safety_alert');
  const changes = ofType('intervention_started', 'intervention_ended');
  let maxTimingErrorMs = 0;
  rows.forEach(([time, second, active, , , , clickTotal, alertTotal], index) => {
    if (Number(second) !== index) {
      return problems.push(`Row ${index + 1} is for second ${second} instead of ${index}`);
    }
    // An event in the same millisecond as a row can be on either side of it.
    const before = (list: LoggedEvent[]) => list.filter((event) => event.sim_seconds < index);
    const upTo = (list: LoggedEvent[]) => list.filter((event) => event.sim_seconds <= index);
    const isTotal = (value: string | undefined, list: LoggedEvent[]) =>
      Number(value) >= before(list).length && Number(value) <= upTo(list).length;
    if (!isTotal(clickTotal, clicks)) problems.push(`Second ${index}: clicks do not match`);
    if (!isTotal(alertTotal, alerts)) problems.push(`Second ${index}: safety alerts do not match`);
    if (![before(changes), upTo(changes)].some((list) => activeAfter(list) === sorted(active))) {
      problems.push(`Second ${index}: active interventions do not match`);
    }
    const clock = index === 0 ? clockStarts[0] : before(clockStarts).at(-1);
    if (!clock) return problems.push(`Second ${index}: the run was not going`);
    const due = Date.parse(clock.time) + (index - clock.sim_seconds) * 1000;
    maxTimingErrorMs = Math.max(maxTimingErrorMs, Math.abs(Date.parse(time!) - due));
  });
  if (maxTimingErrorMs > MAX_TIMING_ERROR_MS) {
    problems.push(
      `Row times are up to ${Math.round(maxTimingErrorMs)} ms off. Was the computer's clock changed during the run?`,
    );
  }

  const more = problems.length - MAX_PROBLEMS;
  return {
    problems: more > 0 ? [...problems.slice(0, MAX_PROBLEMS), `… and ${more} more`] : problems,
    rows: rows.length,
    events: events.length,
    pauses: ofType('run_paused').length,
    maxTimingErrorMs,
  };
}

const sorted = (cell: string | undefined) => (cell ?? '').split('|').sort().join('|');

function activeAfter(changes: LoggedEvent[]): string {
  const active = new Set<string>();
  for (const { type, intervention } of changes) {
    if (type === 'intervention_started') active.add(intervention!);
    else active.delete(intervention!);
  }
  return [...active].sort().join('|') || 'NONE';
}
