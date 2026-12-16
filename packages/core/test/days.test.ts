import { describe, expect, it } from 'vitest';
import { dayToIso, historyStart, toDay } from '../src/days.ts';

describe('days', () => {
  it('separates instants on either side of local midnight', () => {
    expect(toDay(new Date(2026, 4, 2, 0, 30)) - toDay(new Date(2026, 4, 1, 23, 30))).toBe(1);
  });

  it('counts whole days across a daylight-saving change', () => {
    expect(toDay('2026-03-30T12:00:00') - toDay('2026-03-27T12:00:00')).toBe(3);
    expect(toDay('2026-10-26T00:30:00') - toDay('2026-10-24T23:30:00')).toBe(2);
  });

  it('round-trips a calendar date', () => {
    expect(dayToIso(toDay('2026-12-16'))).toBe('2026-12-16');
  });

  it('accepts Jira timestamps and epoch milliseconds', () => {
    const at = '2026-05-01T12:00:00.000+0100';
    expect(toDay(at)).toBe(toDay(Date.parse('2026-05-01T12:00:00.000+01:00')));
  });

  it('derives the start of the history', () => {
    const today = toDay('2026-12-16');
    expect(historyStart({ kind: 'all' }, today)).toBeNull();
    expect(dayToIso(historyStart({ kind: 'months', months: 12 }, today)!)).toBe('2025-12-16');
    expect(dayToIso(historyStart({ kind: 'since', date: '2026-02-01' }, today)!)).toBe('2026-02-01');
  });

  it('keeps month arithmetic inside the target month', () => {
    expect(dayToIso(historyStart({ kind: 'months', months: 1 }, toDay('2026-03-31'))!)).toBe('2026-02-28');
  });
});
