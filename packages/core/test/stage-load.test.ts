import { describe, expect, it } from 'vitest';
import { derive } from '../src/derive.ts';
import { stageLoad } from '../src/flow.ts';
import { mapping, raw, d0 } from './helpers.ts';

describe('stageLoad', () => {
  const today = d0 + 10;
  const items = derive(
    [
      raw([['dev', 1]], { key: 'A-1', statusId: 'dev' }),
      raw([['dev', 6]], { key: 'A-2', statusId: 'dev' }),
      raw([['dev', 2], ['done', 5]], { key: 'A-3', statusId: 'done' }),
      raw([], { key: 'A-4' }),
    ],
    mapping,
    { today, historyStart: null, excludedTypes: null },
  ).items;

  it('counts what sits in each active stage today, oldest first', () => {
    const load = stageLoad(items, mapping.stages, today);
    expect(load.map((s) => s.stage.name)).toEqual(['Dev', 'Test']);
    expect(load[0].items.map((i) => i.raw.key)).toEqual(['A-1', 'A-2']);
    expect(load[0].oldest).toBe(10);
  });

  it('reports an empty stage as empty rather than leaving it out', () => {
    expect(stageLoad([], mapping.stages, today).every((s) => s.items.length === 0 && s.oldest === null)).toBe(true);
  });
});
