import { dayOf, dayParts, type Day } from './days.ts';
import { stageOn, type Item } from './derive.ts';
import type { Stage } from './types.ts';
import { average, percentileAtMost } from './percentiles.ts';

export interface Range {
  from: Day;
  to: Day;
}

export type Unit = 'day' | 'week' | 'month';

export function blockedInCycle(item: Item, today: Day = item.end ?? 0): number {
  if (item.start === null) return 0;
  const until = item.end ?? today;
  let count = 0;
  for (const day of item.blocked) if (day >= item.start && day <= until) count++;
  return count;
}

export function cycleTime(item: Item, includeBlocked: boolean): number | null {
  if (item.start === null || item.end === null) return null;
  const days = item.end - item.start + 1;
  return includeBlocked ? days : Math.max(1, days - blockedInCycle(item));
}

export interface CycleTimePoint {
  item: Item;
  end: Day;
  days: number;
}

/** Finished items of the range, in order of completion. */
export function cycleTimes(items: Item[], range: Range, includeBlocked: boolean): CycleTimePoint[] {
  return items
    .flatMap((item) => {
      const days = cycleTime(item, includeBlocked);
      return days !== null && item.end! >= range.from && item.end! <= range.to ? [{ item, end: item.end!, days }] : [];
    })
    .sort((a, b) => a.end - b.end || (a.item.endAt ?? 0) - (b.item.endAt ?? 0) || a.item.raw.key.localeCompare(b.item.raw.key));
}

const inProgress = (item: Item, day: Day) => item.start !== null && item.start <= day && (item.end === null || item.end > day);

export interface AgingPoint {
  item: Item;
  stage: number;
  age: number;
}

export function agingWip(items: Item[], asOf: Day): AgingPoint[] {
  return items
    .filter((item) => inProgress(item, asOf))
    .map((item) => ({ item, stage: stageOn(item, asOf)!, age: asOf - item.start! + 1 }));
}

export const PACE_PERCENTILES = [50, 70, 85, 95];

/** Per active stage, the ages by which finished items had left it. Null until there are ten finished items. */
export function paceBands(items: Item[], stageCount: number): number[][] | null {
  const finished = items.filter((i) => i.start !== null && i.end !== null);
  if (finished.length < 10) return null;
  return Array.from({ length: stageCount }, (_, stage) => {
    const ages = finished.flatMap((item) => {
      if (item.stageKinds[stage] !== 'active') return [];
      const left = item.stageDates[stage + 1] ?? null;
      return left === null ? [] : [left - item.start! + 1];
    });
    return ages.length ? PACE_PERCENTILES.map((p) => percentileAtMost(ages, p)!) : [];
  });
}

export function wipByDay(items: Item[], from: Day, to: Day): { day: Day; items: Item[]; totalAge: number }[] {
  const series = [];
  for (let day = from; day <= to; day++) {
    const open = items.filter((i) => inProgress(i, day));
    series.push({ day, items: open, totalAge: open.reduce((sum, i) => sum + day - i.start! + 1, 0) });
  }
  return series;
}

export function throughputByDay(items: Item[], from: Day, to: Day): { day: Day; items: Item[] }[] {
  const byDay = new Map<Day, Item[]>();
  for (const item of items) {
    if (item.end === null) continue;
    byDay.set(item.end, [...(byDay.get(item.end) ?? []), item]);
  }
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({ day: from + i, items: byDay.get(from + i) ?? [] }));
}

export function bucketStart(day: Day, unit: Unit): Day {
  if (unit === 'day') return day;
  const { year, month, weekday } = dayParts(day);
  return unit === 'week' ? day - ((weekday + 6) % 7) : dayOf(year, month, 1);
}

export function bucket(series: { day: Day; items: Item[] }[], unit: Unit): { day: Day; count: number; items: Item[] }[] {
  const buckets = new Map<Day, Item[]>();
  for (const { day, items } of series) {
    const start = bucketStart(day, unit);
    buckets.set(start, [...(buckets.get(start) ?? []), ...items]);
  }
  return [...buckets].map(([day, items]) => ({ day, count: items.length, items }));
}

export function movingAverage(values: number[], window: number): (number | null)[] {
  const size = Math.max(1, Math.floor(window));
  return values.map((_, i) => (i + 1 < size ? null : average(values.slice(i + 1 - size, i + 1))));
}

/** How many items had entered each stage by the end of each day. */
export function cfd(items: Item[], stageCount: number, from: Day, to: Day): { day: Day; entered: number[] }[] {
  const series = [];
  for (let day = from; day <= to; day++) {
    const entered = new Array<number>(stageCount).fill(0);
    for (const item of items) {
      for (let k = 0; k < stageCount; k++) {
        const date = item.stageDates[k];
        if (date !== null && date <= day) entered[k]++;
      }
    }
    series.push({ day, entered });
  }
  return series;
}

/** Started against finished per month, running totals from the start of the range. */
export function pace(items: Item[], from: Day, to: Day) {
  const months = new Map<Day, { started: number; finished: number }>();
  for (let day = from; day <= to; day++) months.set(bucketStart(day, 'month'), { started: 0, finished: 0 });
  for (const item of items) {
    for (const [day, field] of [[item.start, 'started'], [item.end, 'finished']] as const) {
      if (day !== null && day >= from && day <= to) months.get(bucketStart(day, 'month'))![field]++;
    }
  }
  let started = 0;
  let finished = 0;
  return [...months].map(([month, m]) => ({ month, started: (started += m.started), finished: (finished += m.finished) }));
}

export function cfdSummary(items: Item[], stageCount: number, from: Day, to: Day) {
  const days = Math.max(1, to - from + 1);
  const flow = cfd(items, stageCount, from - 1, to);
  const [before, series] = [flow[0], flow.slice(1)];
  const inRange = (day: Day | null) => day !== null && day >= from && day <= to;
  const throughput = items.filter((i) => inRange(i.end)).length / days;
  const averageWip = average(wipByDay(items, from, to).map((d) => d.items.length)) ?? 0;
  const kinds = items[0]?.stageKinds ?? [];
  const perStage = Array.from({ length: stageCount }, (_, k) => {
    if (kinds[k] !== 'active') return { wip: 0, cycleTime: null };
    const wip = average(series.map((d) => d.entered[k] - (d.entered[k + 1] ?? 0))) ?? 0;
    const leaving = ((series.at(-1)?.entered[k + 1] ?? 0) - (before.entered[k + 1] ?? 0)) / days;
    return { wip, cycleTime: leaving > 0 ? wip / leaving : null };
  });
  return {
    arrivalRate: items.filter((i) => inRange(i.start)).length / days,
    throughput,
    averageWip,
    cycleTime: throughput > 0 ? averageWip / throughput : null,
    perStage,
  };
}


/** What sits in each active stage on a day, oldest first. Every active stage is listed, empty or not. */
export function stageLoad(items: Item[], stages: Stage[], asOf: Day): { stage: Stage; items: Item[]; oldest: number | null }[] {
  const points = agingWip(items, asOf).sort((a, b) => b.age - a.age);
  return stages.flatMap((stage, index) => {
    if (stage.kind !== 'active') return [];
    const here = points.filter((p) => p.stage === index);
    return [{ stage, items: here.map((p) => p.item), oldest: here[0]?.age ?? null }];
  });
}
