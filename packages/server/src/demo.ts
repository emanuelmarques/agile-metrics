import { dayParts, DEFAULT_DISCARDED_RESOLUTIONS, type DataSet, type Day, type JiraStatus, type RawItem, type Stage } from '@agile/core';

const statuses: JiraStatus[] = [
  { id: '1', name: 'Backlog', category: 'new' },
  { id: '2', name: 'Analysis', category: 'indeterminate' },
  { id: '3', name: 'In Progress', category: 'indeterminate' },
  { id: '4', name: 'Ready for Review', category: 'indeterminate' },
  { id: '5', name: 'Testing', category: 'indeterminate' },
  { id: '6', name: 'Done', category: 'done' },
  { id: '7', name: 'Cancelled', category: 'done' },
];

const stages: Stage[] = statuses.slice(0, 6).map((s) => ({
  id: `stage-${s.id}`,
  name: s.name,
  kind: s.category === 'new' ? 'not_started' : s.category === 'done' ? 'done' : 'active',
  queue: s.name === 'Ready for Review',
  statusIds: [s.id],
}));

/** mulberry32: a small seeded generator, so the sample looks the same on every run. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isWeekend = (day: Day) => [0, 6].includes(dayParts(day).weekday);

export function demoData(today: Day): { dataset: DataSet; items: RawItem[]; statuses: JiraStatus[] } {
  const next = random(42);
  const between = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(list: T[]) => list[Math.floor(next() * list.length)];
  const at = (day: Day, hour: number) => {
    const { year, month, date } = dayParts(day);
    return new Date(year, month, date, hour).toISOString();
  };

  const items: RawItem[] = [];
  for (let day = today - 270; day <= today; day++) {
    const arrivals = isWeekend(day) ? 0 : pick([0, 1, 1, 2, 2, 3]);
    for (let n = 0; n < arrivals; n++) {
      const number = items.length + 1;
      const type = pick(['Story', 'Story', 'Story', 'Bug', 'Bug', 'Task']);
      const item: RawItem = {
        id: String(10_000 + number),
        key: `DEMO-${number}`,
        summary: `${pick(['Add', 'Fix', 'Improve', 'Review', 'Remove'])} ${pick(['checkout', 'search', 'login', 'report', 'profile', 'export', 'alerts'])} ${pick(['screen', 'flow', 'endpoint', 'validation', 'layout'])}`,
        url: '',
        type,
        typeLevel: 0,
        priority: pick(['High', 'Medium', 'Medium', 'Low']),
        labels: next() < 0.3 ? [pick(['customer', 'tech-debt', 'security'])] : [],
        components: [pick(['web', 'api', 'mobile'])],
        fixVersions: [],
        assignee: pick(['Alex', 'Sam', 'Jordan', 'Riley', 'Casey']),
        custom: {},
        created: at(day, 9),
        statusId: '1',
        resolution: '',
        statusChanges: [],
        flagChanges: [],
      };
      items.push(item);

      let clock = day;
      // Durations are counted in working days.
      const move = (to: string, after: number) => {
        for (let left = after; left > 0; left--) do clock++; while (isWeekend(clock));
        if (clock > today) return false;
        item.statusChanges.push({ at: at(clock, 10 + item.statusChanges.length), from: item.statusId, to });
        item.statusId = to;
        return true;
      };

      if (next() < 0.05) {
        if (move('7', between(3, 40))) item.resolution = "Won't Do";
        continue;
      }
      if (!move('2', between(1, 25))) continue;
      // A few items get stuck, so that ageing and stalled alerts have something to show.
      const stuck = day > today - 80 && number % 41 === 0;
      const blockedAfter = next() < 0.1 ? between(0, 2) : null;
      const size = next() < 0.1 ? 3 : 1;
      if (!move('3', between(0, 3) * size)) continue;
      if (blockedAfter !== null && clock + blockedAfter <= today) {
        item.flagChanges.push({ at: at(clock + blockedAfter, 12), flagged: true });
        const lifted = clock + blockedAfter + between(1, 5);
        if (lifted <= today) item.flagChanges.push({ at: at(lifted, 12), flagged: false });
      }
      if (stuck) continue;
      if (!move('4', between(1, 6) * size)) continue;
      if (!move('5', between(0, 4))) continue;
      // Now and then testing sends work back.
      if (next() < 0.08) {
        if (!move('3', between(1, 2)) || !move('5', between(1, 3))) continue;
      }
      if (move('6', between(0, 3) * size)) item.resolution = 'Done';
    }
  }

  // One sub-task and one epic, to show that they are left out by default.
  Object.assign(items[10], { type: 'Sub-task', typeLevel: -1 });
  Object.assign(items[20], { type: 'Epic', typeLevel: 1 });

  const dataset: DataSet = {
    id: 'demo',
    name: 'Sample data',
    source: { kind: 'demo' },
    history: { kind: 'all' },
    excludedTypes: null,
    customFields: [],
    mapping: { stages, discardedStatusIds: ['7'], discardedResolutions: DEFAULT_DISCARDED_RESOLUTIONS },
    lastSync: null,
  };
  return { dataset, items, statuses };
}
