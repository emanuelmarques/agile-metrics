import { describe, expect, it } from 'vitest';
import { derive } from '../src/derive.ts';
import { applyFilter, fieldValues, resolvePeriod } from '../src/filters.ts';
import { suggestMapping } from '../src/mapping.ts';
import { mappingProblem, withHiddenStages } from '../src/stages.ts';
import type { JiraStatus } from '../src/types.ts';
import { d0, dayOf, mapping, raw } from './helpers.ts';

const names = (m: typeof mapping) => m.stages.map((s) => `${s.name}:${s.kind}:${s.statusIds.join('+')}`);

describe('hidden stages', () => {
  it('merges a middle stage into the one above', () => {
    expect(names(withHiddenStages(mapping, ['Test']))).toEqual(['Backlog:not_started:backlog', 'Dev:active:dev+test', 'Done:done:done']);
  });
  it('moves the finish earlier when the last stage is hidden', () => {
    expect(names(withHiddenStages(mapping, ['Done']))).toEqual(['Backlog:not_started:backlog', 'Dev:active:dev', 'Test:done:test+done']);
  });
  it('moves the start later when the first active stage is hidden', () => {
    expect(names(withHiddenStages(mapping, ['Dev']))).toEqual(['Backlog:not_started:backlog+dev', 'Test:active:test', 'Done:done:done']);
  });
  it('reports a mapping that cannot be measured', () => {
    expect(mappingProblem(mapping)).toBeNull();
    expect(mappingProblem({ ...mapping, stages: mapping.stages.filter((s) => s.kind !== 'done') })).toContain('done stage');
    expect(mappingProblem({ ...mapping, stages: mapping.stages.filter((s) => s.kind !== 'active') })).toContain('active stage');
    expect(mappingProblem({ ...mapping, stages: [...mapping.stages].reverse() })).toContain('order');
  });
});

describe('filters and periods', () => {
  const items = derive(
    [raw([['dev', 1]], { labels: ['a', 'b'] }), raw([['dev', 2]], { key: 'A-2', priority: '', custom: { cf: ['x'] } })],
    mapping,
    { today: d0 + 10, historyStart: null, excludedTypes: null },
  ).items;

  it('matches any of the allowed values in every filtered field', () => {
    expect(applyFilter(items, { labels: ['b'] }).map((i) => i.raw.key)).toEqual(['A-1']);
    expect(applyFilter(items, { priority: ['(none)'], 'custom:cf': ['x'] }).map((i) => i.raw.key)).toEqual(['A-2']);
    expect(applyFilter(items, { labels: [] })).toHaveLength(2);
    expect(fieldValues(items[1].raw, 'labels')).toEqual(['(none)']);
  });

  it('resolves relative periods', () => {
    const today = dayOf(2026, 11, 16);
    expect(resolvePeriod({ kind: 'last30' }, today, items)).toEqual({ from: today - 29, to: today });
    expect(resolvePeriod({ kind: 'thisMonth' }, today, items)).toEqual({ from: dayOf(2026, 11, 1), to: today });
    expect(resolvePeriod({ kind: 'previousMonth' }, today, items)).toEqual({ from: dayOf(2026, 10, 1), to: dayOf(2026, 10, 30) });
    expect(resolvePeriod({ kind: 'thisYear' }, today, items)).toEqual({ from: dayOf(2026, 0, 1), to: today });
    expect(resolvePeriod({ kind: 'all' }, today, items)).toEqual({ from: d0 + 1, to: today });
    expect(resolvePeriod({ kind: 'all' }, today, [])).toEqual({ from: today, to: today });
  });

  // While a year is being typed, a date field reports years such as 0202.
  it('keeps hand-picked dates within reason, so a half-typed year cannot freeze the charts', () => {
    const today = dayOf(2026, 11, 16);
    const period = { kind: 'fixed' as const, from: dayOf(202, 0, 1), to: dayOf(9999, 0, 1) };
    expect(resolvePeriod(period, today, [])).toEqual({ from: dayOf(1990, 0, 1), to: today });
    expect(resolvePeriod({ kind: 'fixed', from: today + 5, to: today + 9 }, today, [])).toEqual({ from: today, to: today });
  });
});

describe('suggested mapping', () => {
  const statuses: JiraStatus[] = [
    { id: 'done', name: 'Done', category: 'done' },
    { id: 'todo', name: 'To Do', category: 'new' },
    { id: 'wait', name: 'Ready for Review', category: 'indeterminate' },
    { id: 'no', name: "Won't Do", category: 'done' },
  ];

  it('follows the board columns', () => {
    const columns = [{ name: 'To Do', statusIds: ['todo'] }, { name: 'Review', statusIds: ['wait'] }, { name: 'Done', statusIds: ['done', 'no'] }];
    const m = suggestMapping(statuses, [], columns);
    expect(names(m)).toEqual(['To Do:not_started:todo', 'Review:active:wait', 'Done:done:done']);
    expect(m.discardedStatusIds).toEqual(['no']);
    expect(mappingProblem(m)).toBeNull();
  });

  it('builds one stage per status without a board, with a single done stage', () => {
    const m = suggestMapping(statuses, [], null);
    expect(names(m)).toEqual(['To Do:not_started:todo', 'Ready for Review:active:wait', 'Done:done:done']);
    expect(m.stages[1].queue).toBe(true);
    expect(m.discardedResolutions).toContain('Duplicate');
  });
});
