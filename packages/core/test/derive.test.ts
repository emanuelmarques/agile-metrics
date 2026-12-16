import { describe, expect, it } from 'vitest';
import { daysPerStage, derive, stageOn, type DeriveOptions } from '../src/derive.ts';
import { at, d0, mapping, raw } from './helpers.ts';

const options: DeriveOptions = { today: d0 + 30, historyStart: null, excludedTypes: null };
const one = (item: ReturnType<typeof raw>, over: Partial<DeriveOptions> = {}) => derive([item], mapping, { ...options, ...over }).items[0];

describe('derive', () => {
  it('dates a straightforward item and gives each day to one stage', () => {
    const item = one(raw([['dev', 1], ['test', 4], ['done', 6]]));
    expect([item.start! - d0, item.end! - d0]).toEqual([1, 6]);
    expect(daysPerStage(item, options.today)).toEqual([0, 3, 3, 0]);
  });

  it('gives an item closed straight from the backlog a one-day cycle', () => {
    const item = one(raw([['done', 5]]));
    expect([item.start! - d0, item.end! - d0]).toEqual([5, 5]);
    expect(daysPerStage(item, options.today)).toEqual([0, 1, 0, 0]);
  });

  it('forgets later stages when an item moves back', () => {
    const item = one(raw([['dev', 1], ['test', 3], ['dev', 5]]));
    expect(item.stageDates[2]).toBeNull();
    expect(stageOn(item, d0 + 3)).toBe(1);
  });

  it('treats a reopened item as work in progress again', () => {
    const item = one(raw([['dev', 1], ['done', 3], ['dev', 6]]));
    expect(item.end).toBeNull();
    expect(item.start).toBe(d0 + 1);
  });

  it('counts creation as entry into the initial status', () => {
    expect(one(raw([], { statusId: 'dev' })).start).toBe(d0);
  });

  it('gives the same result for history out of order', () => {
    const item = raw([['dev', 1], ['test', 4], ['done', 6]]);
    const shuffled = { ...item, statusChanges: [item.statusChanges[2], item.statusChanges[0], item.statusChanges[1]] };
    expect(one(shuffled).stageDates).toEqual(one(item).stageDates);
  });

  it('sets aside unmapped and discarded items', () => {
    const result = derive(
      [raw([['dev', 1], ['mystery', 2]]), raw([['dev', 1], ['cancelled', 2]]), raw([['done', 2]], { resolution: 'Duplicate' })],
      mapping,
      options,
    );
    expect([result.items.length, result.unmapped.length, result.discarded.length]).toEqual([0, 1, 2]);
  });

  it('ignores a pass through an unmapped status', () => {
    expect(one(raw([['mystery', 1], ['dev', 2], ['done', 4]])).start).toBe(d0 + 2);
  });

  it('counts blocked days, but not a block lifted the same day', () => {
    const flags = (on: number, off: number) => [{ at: at(on, 9), flagged: true }, { at: at(off, 17), flagged: false }];
    expect(one(raw([['dev', 1]], { flagChanges: flags(2, 2) })).blocked.size).toBe(0);
    expect(one(raw([['dev', 1]], { flagChanges: flags(1, 3) })).blocked.size).toBe(3);
    const open = one(raw([['dev', 1]], { flagChanges: [{ at: at(29), flagged: true }] }));
    expect([open.blocked.size, open.blockedNow]).toEqual([2, true]);
  });

  it('drops items finished before the history starts', () => {
    expect(derive([raw([['done', 2]])], mapping, { ...options, historyStart: d0 + 3 }).items).toHaveLength(0);
  });

  it('leaves out epics and sub-tasks unless told otherwise', () => {
    const epic = raw([], { typeLevel: 1, type: 'Epic' });
    expect(derive([epic], mapping, options).items).toHaveLength(0);
    expect(derive([epic], mapping, { ...options, excludedTypes: [] }).items).toHaveLength(1);
    expect(derive([raw()], mapping, { ...options, excludedTypes: ['Story'] }).items).toHaveLength(0);
  });
});
