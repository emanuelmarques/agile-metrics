import { describe, expect, it } from 'vitest';
import { flowEfficiency, heatMap, histogram } from '../src/breakdown.ts';
import { processBehaviour } from '../src/behaviour.ts';
import { derive } from '../src/derive.ts';
import { howMany, throughputSamples, when, type Outcomes } from '../src/forecast.ts';
import { agingInsights, attention, cycleTimeInsights, throughputInsights, wipAgeInsights, wipInsights } from '../src/insights.ts';
import { at, d0, mapping, raw } from './helpers.ts';

const ok = (f: ReturnType<typeof howMany>) => f as Outcomes;
const two = Array<number>(20).fill(2);
const mixed = [0, 0, 1, 3, 0, 2, 5, 0, 1, 1, 0, 4];

describe('Monte Carlo', () => {
  it('is certain when every day is the same', () => {
    const forecast = ok(howMany({ samples: two, days: 5, trials: 500, scale: 1 }));
    expect([forecast.at(50), forecast.at(95)]).toEqual([10, 10]);
    expect(ok(when({ samples: two, startDay: d0, items: 10, trials: 500, scale: 1 })).at(85)).toBe(d0 + 4);
    expect(ok(howMany({ samples: two, days: 5, trials: 100, scale: 0.5 })).at(85)).toBe(5);
  });

  it('repeats itself for the same request', () => {
    const request = { samples: mixed, days: 30, trials: 2000, scale: 1 };
    expect(ok(howMany(request)).outcomes).toEqual(ok(howMany(request)).outcomes);
  });

  it('is more cautious at higher confidence', () => {
    const count = ok(howMany({ samples: mixed, days: 30, trials: 2000, scale: 1 }));
    const date = ok(when({ samples: mixed, startDay: d0, items: [20, 30], trials: 2000, scale: 1 }));
    expect(count.at(95)).toBeLessThanOrEqual(count.at(50));
    expect(date.at(95)).toBeGreaterThanOrEqual(date.at(50));
  });

  it('refuses to guess from too little or empty history', () => {
    expect(howMany({ samples: [1, 1], days: 5, trials: 10, scale: 1 })).toHaveProperty('error');
    expect(when({ samples: Array(30).fill(0), startDay: d0, items: 5, trials: 10, scale: 1 })).toHaveProperty('error');
    expect(when({ samples: two, startDay: d0, items: 0, trials: 10, scale: 1 })).toHaveProperty('error');
    expect(when({ samples: two, startDay: d0, items: 5, trials: 10, scale: 0 })).toHaveProperty('error');
  });

  it('leaves out today and the days before the history', () => {
    const items = derive([raw([['dev', 1], ['done', 3]])], mapping, { today: d0 + 5, historyStart: null, excludedTypes: null }).items;
    expect(throughputSamples(items, d0 - 30, d0 + 5, d0 + 5, null)).toEqual([0, 0, 1, 0]);
    expect(throughputSamples(items, d0 - 30, d0 + 5, d0 + 5, d0 + 3)).toEqual([1, 0]);
  });
});

describe('process behaviour', () => {
  it('uses the moving range, not the standard deviation', () => {
    const chart = processBehaviour([4, 6, 5, 7])!;
    expect(chart.mrMean).toBeCloseTo(5 / 3);
    expect(chart.sigma).toBeCloseTo(chart.mrMean / 1.128);
    expect(chart.upper).toBeCloseTo(5.5 + 2.66 * chart.mrMean);
    expect(chart.lower).toBeCloseTo(5.5 - 2.66 * chart.mrMean);
  });
  it('flags a spike as a large change', () => {
    expect(processBehaviour([5, 5, 5, 5, 5, 50, 5, 5, 5])!.signals).toContainEqual({ index: 5, rule: 'large' });
  });
  it('flags eight in a row on one side', () => {
    const chart = processBehaviour([1, 9, 1, 9, 1, 9, 1, 9, 6, 6, 6, 6, 6, 6, 6, 6, 6])!;
    expect(chart.signals).toContainEqual({ index: 15, rule: 'smallSustained' });
    expect(chart.lower).toBe(0);
  });
  it('needs two points', () => {
    expect(processBehaviour([3])).toBeNull();
  });
});

describe('breakdowns', () => {
  const queued = { ...mapping, stages: mapping.stages.map((s) => ({ ...s, queue: s.id === 'Test' })) };
  const items = derive(
    [raw([['dev', 1], ['test', 4], ['done', 4]], { flagChanges: [{ at: at(4), flagged: true }, { at: at(5), flagged: false }] })],
    queued,
    { today: d0 + 10, historyStart: null, excludedTypes: null },
  ).items;
  const options = { blockedIsIdle: true, queueStageIds: ['Test'], includeZero: true, includeShort: true };

  it('counts a day that is both queued and blocked once', () => {
    expect(flowEfficiency(items, queued.stages, options).values.map((v) => v.percent)).toEqual([75]);
  });
  it('cannot measure efficiency with nothing marked as idle', () => {
    expect(flowEfficiency(items, queued.stages, { ...options, blockedIsIdle: false, queueStageIds: [] }).average).toBeNull();
  });
  it('sums days per attribute and stage', () => {
    const map = heatMap(items, 4, 'priority', d0 + 10);
    expect([map.rows, map.days]).toEqual([['High'], [[0, 3, 1, 0]]]);
  });
  it('fills the gaps of a histogram', () => {
    expect(histogram([1, 3, 3])).toEqual([{ value: 1, count: 1 }, { value: 2, count: 0 }, { value: 3, count: 2 }]);
    expect(histogram([])).toEqual([]);
  });
});

describe('insights', () => {
  it('says nothing strange about no data', () => {
    const sentences = [
      ...cycleTimeInsights([]),
      ...agingInsights([], { p85: null, stalledAfter: 7, today: d0 }),
      ...wipInsights([], {}),
      ...wipAgeInsights([]),
      ...throughputInsights([]),
    ];
    expect(sentences.join(' ')).not.toMatch(/NaN|null|undefined|Infinity/);
  });

  it('lists work that needs attention with its reasons', () => {
    const items = derive([raw([['dev', 1]], { flagChanges: [{ at: at(2), flagged: true }] })], mapping, {
      today: d0 + 20, historyStart: null, excludedTypes: null,
    }).items;
    expect(attention(items, { p85: 5, stalledAfter: 7, today: d0 + 20 })[0].reasons).toEqual([
      'Older than 85% of finished items', 'No stage change for 19 days', 'Blocked',
    ]);
  });
});
