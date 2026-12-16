import { describe, expect, it } from 'vitest';
import { derive } from '../src/derive.ts';
import { agingWip, bucket, cfd, cfdSummary, cycleTime, cycleTimes, movingAverage, paceBands, throughputByDay, wipByDay } from '../src/flow.ts';
import { percentileAtLeast, percentileAtMost } from '../src/percentiles.ts';
import { at, d0, mapping, raw } from './helpers.ts';

const items = (list: ReturnType<typeof raw>[]) => derive(list, mapping, { today: d0 + 20, historyStart: null, excludedTypes: null }).items;
const sample = items([
  raw([['dev', 1], ['test', 4], ['done', 6]], { key: 'A-1' }),
  raw([['dev', 2], ['done', 6]], { key: 'A-2', flagChanges: [{ at: at(3), flagged: true }, { at: at(4), flagged: false }] }),
  raw([['dev', 5]], { key: 'A-3' }),
]);

describe('percentiles', () => {
  const ten = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  it('reads "at most" and "at least" from opposite ends', () => {
    expect(percentileAtMost(ten, 85)).toBe(9);
    expect(percentileAtLeast(ten, 85)).toBe(2);
    expect(percentileAtMost([5], 1)).toBe(5);
  });
  it('has no value for no data', () => {
    expect([percentileAtMost([], 85), percentileAtLeast([], 85)]).toEqual([null, null]);
  });
});

describe('flow metrics', () => {
  it('computes cycle time with and without blocked days', () => {
    expect(cycleTime(sample[1], true)).toBe(5);
    expect(cycleTime(sample[1], false)).toBe(3);
    expect(cycleTime(sample[2], true)).toBeNull();
    expect(cycleTimes(sample, { from: d0, to: d0 + 20 }, true).map((c) => c.days)).toEqual([6, 5]);
    expect(cycleTimes(sample, { from: d0 + 7, to: d0 + 20 }, true)).toEqual([]);
  });

  it('ages work in progress, also on a past day', () => {
    expect(agingWip(sample, d0 + 8).map((p) => [p.item.raw.key, p.stage, p.age])).toEqual([['A-3', 1, 4]]);
    expect(agingWip(sample, d0 + 4).map((p) => [p.item.raw.key, p.stage])).toEqual([['A-1', 2], ['A-2', 1]]);
  });

  it('needs ten finished items for pace bands', () => {
    expect(paceBands(sample, 4)).toBeNull();
    const many = items(Array.from({ length: 10 }, (_, i) => raw([['dev', 1], ['test', 3], ['done', 4 + i]], { key: `B-${i}` })));
    const bands = paceBands(many, 4)!;
    expect(bands[1]).toEqual([3, 3, 3, 3]);
    expect(bands[2]).toEqual([8, 10, 12, 13]);
  });

  it('does not count an item as in progress on the day it finishes', () => {
    const [before, finish] = wipByDay(sample, d0 + 5, d0 + 6);
    expect([before.items.length, finish.items.length]).toEqual([3, 1]);
    expect(before.totalAge).toBe(5 + 4 + 1);
  });

  it('buckets throughput and averages it', () => {
    const days = throughputByDay(sample, d0, d0 + 13);
    expect(days[6].items).toHaveLength(2);
    expect(bucket(days, 'week').map((b) => b.count)).toEqual([2, 0]);
    expect(bucket(days, 'month')).toHaveLength(1);
    expect(movingAverage([2, 4, 6], 2)).toEqual([null, 3, 5]);
  });

  it('builds a cumulative flow that never decreases towards the finish', () => {
    const days = cfd(sample, 4, d0, d0 + 8);
    expect(days[8].entered).toEqual([3, 3, 2, 2]);
    expect(days[5].entered).toEqual([3, 3, 1, 0]);
    for (const day of days) expect(day.entered[0]).toBeGreaterThanOrEqual(day.entered[1]);
    const summary = cfdSummary(sample, 4, d0, d0 + 9);
    expect(summary.throughput).toBeCloseTo(0.2);
    expect(summary.cycleTime).toBeCloseTo(summary.averageWip / summary.throughput);
  });

  it('copes with nothing finished', () => {
    const summary = cfdSummary([], 4, d0, d0 + 3);
    expect(summary).toMatchObject({ arrivalRate: 0, throughput: 0, averageWip: 0, cycleTime: null });
  });
});
