import type { Day } from './days.ts';
import type { Item } from './derive.ts';
import { NONE } from './filters.ts';
import { cycleTimes, type CycleTimePoint, type Range } from './flow.ts';
import { percentileAtMost } from './percentiles.ts';

export interface Person {
  /** The assignee, or NONE for the items that have nobody. */
  name: string;
  /** Started and not finished, oldest first. */
  open: { item: Item; age: number }[];
  /** Finished in the range, in order of completion. */
  finished: CycleTimePoint[];
  cycleTime50: number | null;
  cycleTime85: number | null;
}

const last = (name: string) => (name === NONE ? 1 : 0);

/**
 * The work by assignee. Jira's current assignee is the only one known, so an item counts for whoever
 * has it now. People are listed by name, not by any result: these numbers are not a ranking.
 */
export function people(items: Item[], range: Range, today: Day): Person[] {
  const byName = new Map<string, Item[]>();
  for (const item of items) {
    const name = item.raw.assignee || NONE;
    byName.set(name, [...(byName.get(name) ?? []), item]);
  }
  return [...byName]
    .map(([name, own]) => {
      const open = own
        .filter((item) => item.start !== null && item.end === null)
        .map((item) => ({ item, age: today - item.start! + 1 }))
        .sort((a, b) => b.age - a.age);
      const finished = cycleTimes(own, range, true);
      const days = finished.map((point) => point.days);
      return { name, open, finished, cycleTime50: percentileAtMost(days, 50), cycleTime85: percentileAtMost(days, 85) };
    })
    .filter((person) => person.open.length > 0 || person.finished.length > 0)
    .sort((a, b) => last(a.name) - last(b.name) || a.name.localeCompare(b.name));
}
