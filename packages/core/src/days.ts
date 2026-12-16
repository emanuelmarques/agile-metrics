import type { History } from './types.ts';

/** Whole days since 1970-01-01, in the computer's time zone. */
export type Day = number;

const MS_PER_DAY = 86_400_000;

export function toDay(value: string | number | Date): Day {
  // A bare calendar date means that date wherever the computer is.
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return Date.parse(`${value}T00:00:00Z`) / MS_PER_DAY;
  }
  const date = new Date(value);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY;
}

export function dayToIso(day: Day): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Calendar parts of a day, independent of the time zone. */
export function dayParts(day: Day): { year: number; month: number; date: number; weekday: number } {
  const d = new Date(day * MS_PER_DAY);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay() };
}

export function dayOf(year: number, month: number, date: number): Day {
  return Date.UTC(year, month, date) / MS_PER_DAY;
}

export function historyStart(history: History, today: Day): Day | null {
  if (history.kind === 'all') return null;
  if (history.kind === 'since') return toDay(history.date);
  const { year, month, date } = dayParts(today);
  const lastOfTarget = dayParts(dayOf(year, month - history.months + 1, 0)).date;
  return dayOf(year, month - history.months, Math.min(date, lastOfTarget));
}
