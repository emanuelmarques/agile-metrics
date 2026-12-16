import { toDay } from '@agile/core';
import { describe, expect, it } from 'vitest';
import { demoData } from '../src/demo.ts';
import { fakeFetch, jsonResponse, testApp } from './helpers.ts';

const today = toDay('2026-12-16');

describe('sample data', () => {
  it('is deterministic for a given day', () => {
    expect(demoData(today)).toEqual(demoData(today));
  });

  it('covers the cases the views need', () => {
    const { items, dataset } = demoData(today);
    const status = (id: string) => items.filter((i) => i.statusId === id);
    expect(items.length).toBeGreaterThanOrEqual(250);
    expect(status('6').length).toBeGreaterThanOrEqual(150);
    expect(['2', '3', '4', '5'].flatMap(status).length).toBeGreaterThanOrEqual(5);
    expect(items.some((i) => i.flagChanges.length > 0)).toBe(true);
    expect(status('7').length).toBeGreaterThan(0);
    expect(items.some((i) => i.typeLevel === -1)).toBe(true);
    expect(items.some((i) => i.typeLevel === 1)).toBe(true);
    expect(dataset.mapping?.stages.map((s) => s.name)).toEqual(['Backlog', 'Analysis', 'In Progress', 'Ready for Review', 'Testing', 'Done']);
    const dates = items.flatMap((i) => [i.created, ...i.statusChanges.map((c) => c.at), ...i.flagChanges.map((c) => c.at)]);
    expect(dates.every((d) => toDay(d) <= today)).toBe(true);
  });

  it('moves no work at the weekend, like a real team', () => {
    const moves = demoData(today).items.flatMap((i) => [i.created, ...i.statusChanges.map((c) => c.at)]);
    expect(moves.filter((at) => [0, 6].includes(new Date(at).getDay()))).toEqual([]);
  });

  it('is loaded through the API without a Jira connection', async () => {
    const { request } = testApp(fakeFetch(() => jsonResponse({}, 500)).fetch);
    const created = (await request('POST', '/api/demo')).json();
    expect(created.id).toBe('demo');
    const served = (await request('GET', '/api/datasets/demo/items')).json();
    expect(served.items.length).toBeGreaterThanOrEqual(250);
    expect(served.statuses).toHaveLength(7);
  });
});
