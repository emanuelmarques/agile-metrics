import type { Day } from './days.ts';
import type { Item } from './derive.ts';
import { throughputByDay } from './flow.ts';
import { percentileAtLeast, percentileAtMost } from './percentiles.ts';

export interface Outcomes {
  outcomes: { value: number; count: number }[];
  trials: number;
  /** The value reached with p% confidence. */
  at(p: number): number;
}

export type Forecast = Outcomes | { error: string };

export const MIN_HISTORY_DAYS = 10;
const MAX_HORIZON = 3650;

/** Items finished per day of the chosen period, without today and without days before the data begins. */
export function throughputSamples(items: Item[], from: Day, to: Day, today: Day, historyStart: Day | null): number[] {
  const firstStart = items.reduce((min, i) => (i.start !== null && i.start < min ? i.start : min), Infinity);
  const first = Math.max(from, historyStart ?? -Infinity, firstStart);
  const last = Math.min(to, today - 1);
  return first > last ? [] : throughputByDay(items, first, last).map((d) => d.items.length);
}

/** mulberry32 seeded from the request, so the same question gets the same answer. */
function generator(request: unknown) {
  let seed = 2166136261;
  for (const char of JSON.stringify(request)) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function problem(samples: number[], scale: number): string | null {
  if (samples.length < MIN_HISTORY_DAYS) return `At least ${MIN_HISTORY_DAYS} days of history are needed.`;
  if (!samples.some((s) => s > 0)) return 'No items were finished in the chosen history period.';
  if (!(scale > 0)) return 'The throughput scale must be greater than zero.';
  return null;
}

function summarise(results: number[], percentile: (values: number[], p: number) => number | null): Outcomes {
  const counts = new Map<number, number>();
  for (const value of results) counts.set(value, (counts.get(value) ?? 0) + 1);
  return {
    outcomes: [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => a.value - b.value),
    trials: results.length,
    at: (p) => percentile(results, p)!,
  };
}

export function howMany(request: { samples: number[]; days: number; trials: number; scale: number }): Forecast {
  const { samples, days, trials, scale } = request;
  const error = problem(samples, scale) ?? (days >= 1 && days <= MAX_HORIZON ? null : 'Choose an end date after the start date.');
  if (error) return { error };
  const next = generator(request);
  const results = Array.from({ length: trials }, () => {
    let total = 0;
    for (let day = 0; day < days; day++) total += samples[Math.floor(next() * samples.length)];
    return Math.floor(total * scale + 1e-9);
  });
  // "At least this many": higher confidence means a smaller number.
  return summarise(results, percentileAtLeast);
}

export function when(request: {
  samples: number[];
  startDay: Day;
  items: number | [number, number];
  trials: number;
  scale: number;
}): Forecast {
  const { samples, startDay, items, trials, scale } = request;
  const [low, high] = Array.isArray(items) ? items : [items, items];
  const error = problem(samples, scale) ?? (low >= 1 && high >= low ? null : 'Enter how many items are left.');
  if (error) return { error };
  const next = generator(request);
  const results = Array.from({ length: trials }, () => {
    const target = low + Math.floor(next() * (high - low + 1));
    let total = 0;
    let days = 0;
    while (total + 1e-9 < target && days < MAX_HORIZON) {
      total += samples[Math.floor(next() * samples.length)] * scale;
      days++;
    }
    return startDay + days - 1;
  });
  return summarise(results, percentileAtMost);
}
