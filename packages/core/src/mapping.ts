import { DEFAULT_DISCARDED_RESOLUTIONS, type BoardColumn, type JiraStatus, type Mapping, type RawItem, type Stage, type StageKind } from './types.ts';

const DISCARD = /cancel|won.?t|duplicate|reject|discard/i;
const QUEUE = /ready|waiting|queue|blocked|on hold/i;
const rank: Record<StageKind, number> = { not_started: 0, active: 1, done: 2 };
const categoryRank = { new: 0, indeterminate: 1, done: 2 };

const kindOf = (statuses: JiraStatus[]): StageKind =>
  statuses.every((s) => s.category === 'new') ? 'not_started' : statuses.every((s) => s.category === 'done') ? 'done' : 'active';

const stage = (name: string, statuses: JiraStatus[]): Stage => {
  const kind = kindOf(statuses);
  return { id: `stage-${statuses[0].id}`, name, kind, queue: kind === 'active' && QUEUE.test(name), statusIds: statuses.map((s) => s.id) };
};

/** A first proposal: board columns when there is a board, otherwise one stage per status. */
export function suggestMapping(statuses: JiraStatus[], items: RawItem[], columns: BoardColumn[] | null): Mapping {
  const discarded = statuses.filter((s) => DISCARD.test(s.name));
  const usable = statuses.filter((s) => !DISCARD.test(s.name));
  const byId = new Map(usable.map((s) => [s.id, s]));
  let stages: Stage[];

  if (columns?.length) {
    stages = columns.flatMap((column) => {
      const members = column.statusIds.flatMap((id) => byId.get(id) ?? []);
      return members.length ? [stage(column.name, members)] : [];
    });
  } else {
    // Statuses seen more often come earlier within a category, which tends to follow the workflow.
    const seen = new Map<string, number>();
    for (const item of items) item.statusChanges.forEach((c, i) => seen.set(c.to, (seen.get(c.to) ?? 0) + i));
    const visits = new Map<string, number>();
    for (const item of items) for (const c of item.statusChanges) visits.set(c.to, (visits.get(c.to) ?? 0) + 1);
    const position = (id: string) => (visits.has(id) ? seen.get(id)! / visits.get(id)! : 0);
    const ordered = [...usable].sort((a, b) => categoryRank[a.category] - categoryRank[b.category] || position(a.id) - position(b.id));
    const done = ordered.filter((s) => s.category === 'done');
    stages = ordered.filter((s) => s.category !== 'done').map((s) => stage(s.name, [s]));
    if (done.length) stages.push(stage(done.length === 1 ? done[0].name : 'Done', done));
  }

  stages.sort((a, b) => rank[a.kind] - rank[b.kind]);
  const last = stages[stages.length - 1];
  if (last && !stages.some((s) => s.kind === 'done')) Object.assign(last, { kind: 'done', queue: false });
  return { stages, discardedStatusIds: discarded.map((s) => s.id), discardedResolutions: DEFAULT_DISCARDED_RESOLUTIONS };
}
