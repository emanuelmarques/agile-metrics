import { dayOf, dayParts, toDay } from '../src/days.ts';
import type { Mapping, RawItem, Stage } from '../src/types.ts';

export const d0 = toDay('2026-03-02');

export const at = (offset: number, hour = 12) => {
  const { year, month, date } = dayParts(d0 + offset);
  return new Date(year, month, date, hour).toISOString();
};

const stage = (name: string, kind: Stage['kind'], statusIds: string[]): Stage => ({ id: name, name, kind, queue: false, statusIds });

export const mapping: Mapping = {
  stages: [stage('Backlog', 'not_started', ['backlog']), stage('Dev', 'active', ['dev']), stage('Test', 'active', ['test']), stage('Done', 'done', ['done'])],
  discardedStatusIds: ['cancelled'],
  discardedResolutions: ['Duplicate'],
};

/** An item created at day 0 that moves through [status, day, hour?] steps. */
export function raw(steps: [string, number, number?][] = [], over: Partial<RawItem> = {}): RawItem {
  const initial = over.statusId ?? 'backlog';
  let status = steps.length ? 'backlog' : initial;
  const statusChanges = steps.map(([to, day, hour]) => {
    const change = { at: at(day, hour), from: status, to };
    status = to;
    return change;
  });
  return {
    id: '1', key: 'A-1', summary: 'Item', url: '', type: 'Story', typeLevel: 0, priority: 'High', labels: [],
    components: [], fixVersions: [], assignee: 'Ada', custom: {}, created: at(0, 8), resolution: '',
    statusChanges, flagChanges: [], ...over, statusId: status,
  };
}

export { dayOf };
