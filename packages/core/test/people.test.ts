import { describe, expect, it } from 'vitest';
import { derive } from '../src/derive.ts';
import { people } from '../src/people.ts';
import { d0, mapping, raw } from './helpers.ts';

const today = d0 + 20;
const items = derive(
  [
    raw([['dev', 1], ['done', 3]], { key: 'A-1', assignee: 'Bruno' }),
    raw([['dev', 2], ['done', 11]], { key: 'A-2', assignee: 'Bruno' }),
    raw([['dev', 18]], { key: 'A-3', assignee: 'Bruno' }),
    raw([['dev', 10]], { key: 'A-4', assignee: 'Bruno' }),
    raw([['dev', 15]], { key: 'A-5', assignee: '' }),
    raw([['dev', 5]], { key: 'A-6', assignee: 'Zoe' }),
    raw([], { key: 'A-7', assignee: 'Not started yet' }),
    raw([['dev', 1], ['done', 2]], { key: 'A-8', assignee: 'Finished long ago' }),
  ],
  mapping,
  { today, historyStart: null, excludedTypes: null },
).items;

const rows = people(items, { from: d0 + 3, to: today }, today);
const bruno = rows.find((r) => r.name === 'Bruno')!;

describe('people', () => {
  it('lists those with work open or finished in the period, by name, with nobody last', () => {
    expect(rows.map((r) => r.name)).toEqual(['Bruno', 'Zoe', '(none)']);
  });
  it('lists what each has in progress, oldest first, with its age in days', () => {
    expect(bruno.open.map((o) => [o.item.raw.key, o.age])).toEqual([['A-4', 11], ['A-3', 3]]);
  });
  it('counts what was finished in the period and the cycle time of it', () => {
    expect(bruno.finished.map((p) => p.item.raw.key)).toEqual(['A-1', 'A-2']);
    expect([bruno.cycleTime50, bruno.cycleTime85]).toEqual([3, 10]);
  });
  it('has no cycle time for someone who finished nothing', () => {
    const zoe = rows.find((r) => r.name === 'Zoe')!;
    expect([zoe.finished, zoe.cycleTime50, zoe.cycleTime85]).toEqual([[], null, null]);
  });
});
