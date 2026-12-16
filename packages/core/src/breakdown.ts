import type { Day } from './days.ts';
import { daysPerStage, stageOn, type Item } from './derive.ts';
import { fieldValues } from './filters.ts';
import { average } from './percentiles.ts';
import type { Stage } from './types.ts';

export interface EfficiencyOptions {
  blockedIsIdle: boolean;
  queueStageIds: string[];
  includeZero: boolean;
  /** Include items with a cycle time of one day or less. */
  includeShort: boolean;
}

export function flowEfficiency(items: Item[], stages: Stage[], options: EfficiencyOptions) {
  const values: { item: Item; percent: number }[] = [];
  const queues = new Set(options.queueStageIds);
  // With nothing counted as idle there is nothing to measure.
  if (options.blockedIsIdle || queues.size > 0) {
    for (const item of items) {
      if (item.start === null || item.end === null) continue;
      const cycle = item.end - item.start + 1;
      let idle = 0;
      for (let day = item.start; day <= item.end; day++) {
        const stage = stageOn(item, day);
        if ((stage !== null && queues.has(stages[stage].id)) || (options.blockedIsIdle && item.blocked.has(day))) idle++;
      }
      const percent = Math.round(((cycle - idle) / cycle) * 100);
      if ((percent > 0 || options.includeZero) && (cycle > 1 || options.includeShort)) values.push({ item, percent });
    }
  }
  return { values, average: average(values.map((v) => v.percent)) };
}

export function heatMap(items: Item[], stageCount: number, field: string, today: Day) {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    if (item.start === null) continue;
    for (const value of fieldValues(item.raw, field)) groups.set(value, [...(groups.get(value) ?? []), item]);
  }
  const rows = [...groups.keys()].sort((a, b) => a.localeCompare(b));
  const days: number[][] = [];
  const cells: Item[][][] = [];
  for (const row of rows) {
    const total = new Array<number>(stageCount).fill(0);
    const members: Item[][] = total.map(() => []);
    for (const item of groups.get(row)!) {
      daysPerStage(item, today).forEach((count, stage) => {
        total[stage] += count;
        if (count > 0) members[stage].push(item);
      });
    }
    days.push(total);
    cells.push(members);
  }
  return { rows, days, items: cells };
}

export function histogram(values: number[]): { value: number; count: number }[] {
  if (!values.length) return [];
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const min = values.reduce((a, b) => Math.min(a, b));
  const max = values.reduce((a, b) => Math.max(a, b));
  return Array.from({ length: max - min + 1 }, (_, i) => ({ value: min + i, count: counts.get(min + i) ?? 0 }));
}
