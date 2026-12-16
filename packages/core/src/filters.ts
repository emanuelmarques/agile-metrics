import { dayOf, dayParts, type Day } from './days.ts';
import type { Item } from './derive.ts';
import type { RawItem } from './types.ts';

/** Field name to the values allowed for it; an empty list means no restriction. */
export type Filter = Record<string, string[]>;

export const NONE = '(none)';

export const STANDARD_FIELDS = ['type', 'priority', 'assignee', 'labels', 'components', 'fixVersions'] as const;

export function fieldValues(raw: RawItem, field: string): string[] {
  const value = field.startsWith('custom:') ? raw.custom[field.slice(7)] : raw[field as (typeof STANDARD_FIELDS)[number]];
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.length ? list : [NONE];
}

export function applyFilter(items: Item[], filter: Filter): Item[] {
  const active = Object.entries(filter).filter(([, allowed]) => allowed.length > 0);
  if (!active.length) return items;
  return items.filter((item) => active.every(([field, allowed]) => fieldValues(item.raw, field).some((v) => allowed.includes(v))));
}

export type Period =
  | { kind: 'fixed'; from: Day; to: Day }
  | { kind: 'last30' | 'last90' | 'thisMonth' | 'previousMonth' | 'thisYear' | 'all' };

export function resolvePeriod(period: Period, today: Day, items: Item[]): { from: Day; to: Day } {
  const { year, month } = dayParts(today);
  switch (period.kind) {
    case 'fixed': {
      // A date field reports years such as 0202 while one is being typed; counting day by day from
      // there would freeze the page.
      const from = Math.min(Math.max(period.from, dayOf(1990, 0, 1)), today);
      return { from, to: Math.min(Math.max(period.to, from), today) };
    }
    case 'last30':
      return { from: today - 29, to: today };
    case 'last90':
      return { from: today - 89, to: today };
    case 'thisMonth':
      return { from: dayOf(year, month, 1), to: today };
    case 'previousMonth':
      return { from: dayOf(year, month - 1, 1), to: dayOf(year, month, 0) };
    case 'thisYear':
      return { from: dayOf(year, 0, 1), to: today };
    case 'all':
      // All time starts when the first item entered an active stage.
      return { from: items.reduce((min, i) => (i.start !== null && i.start < min ? i.start : min), today), to: today };
  }
}
