import { COLUMNS, type Column, type RowContext } from './columns';
import type { EventType } from './events';

const toCell = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const toLine = (values: readonly (string | number)[]) => `${values.map(toCell).join(',')}\n`;

/** Turns run state and counted events into the lines of the one-row-per-second table. */
export class TimeSeries {
  private readonly totals = new Map<EventType, number>();
  private totalsAtLastRow = new Map<EventType, number>();

  constructor(private readonly columns: readonly Column[] = COLUMNS) {}

  header(): string {
    return toLine(this.columns.map(({ name }) => name));
  }

  count(type: EventType): void {
    this.totals.set(type, (this.totals.get(type) ?? 0) + 1);
  }

  row(row: Pick<RowContext, 'second' | 'wallTimeMs' | 'state'>): string {
    const total = (type: EventType) => this.totals.get(type) ?? 0;
    const context: RowContext = {
      ...row,
      total,
      sinceLastRow: (type) => total(type) - (this.totalsAtLastRow.get(type) ?? 0),
    };
    const line = toLine(this.columns.map(({ value }) => value(context)));
    this.totalsAtLastRow = new Map(this.totals);
    return line;
  }
}
