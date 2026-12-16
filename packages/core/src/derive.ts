import { toDay, type Day } from './days.ts';
import type { Mapping, RawItem } from './types.ts';

export interface Item {
  raw: RawItem;
  /** Date the item entered each mapped stage, following the move-back rule. */
  stageDates: (Day | null)[];
  stageKinds: ('not_started' | 'active' | 'done')[];
  start: Day | null;
  end: Day | null;
  /** Instant of completion, to order items finished on the same day. */
  endAt: number | null;
  stageBeforeDone: number | null;
  lastMoved: Day;
  blocked: Set<Day>;
  blockedNow: boolean;
}

export interface DeriveOptions {
  today: Day;
  historyStart: Day | null;
  excludedTypes: string[] | null;
}

export interface Derived {
  items: Item[];
  discarded: RawItem[];
  unmapped: RawItem[];
}

function blockedDays(raw: RawItem, today: Day): { days: Set<Day>; open: boolean } {
  const days = new Set<Day>();
  const add = (from: Day, to: Day) => {
    for (let day = from; day <= to; day++) days.add(day);
  };
  let since: Day | null = null;
  for (const change of [...raw.flagChanges].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    if (change.flagged) since ??= toDay(change.at);
    else if (since !== null) {
      const until = toDay(change.at);
      // Blocked and unblocked on the same day does not count.
      if (until > since) add(since, until);
      since = null;
    }
  }
  if (since !== null) add(since, today);
  return { days, open: since !== null };
}

function deriveItem(raw: RawItem, mapping: Mapping, stageByStatus: Map<string, number>, today: Day): Item {
  const stages = mapping.stages;
  const stageDates: (Day | null)[] = stages.map(() => null);
  const changes = [...raw.statusChanges].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const events = [{ at: raw.created, status: changes[0]?.from ?? raw.statusId }, ...changes.map((c) => ({ at: c.at, status: c.to }))];

  let current: number | null = null;
  let lastMoved = toDay(raw.created);
  let stageBeforeDone: number | null = null;
  let endAt: number | null = null;
  for (const event of events) {
    const k = stageByStatus.get(event.status);
    if (k === undefined) continue;
    const day = toDay(event.at);
    for (let i = 0; i < stages.length; i++) stageDates[i] = i <= k ? (stageDates[i] ?? day) : null;
    if (k !== current) lastMoved = day;
    if (stages[k].kind !== 'done') {
      stageBeforeDone = null;
      endAt = null;
    } else if (current === null || stages[current].kind !== 'done') {
      stageBeforeDone = current;
      endAt = Date.parse(event.at);
    }
    current = k;
  }

  const firstActive = stages.findIndex((s) => s.kind === 'active');
  const firstDone = stages.findIndex((s) => s.kind === 'done');
  const end = firstDone < 0 ? null : stageDates[firstDone];
  const blocked = blockedDays(raw, today);
  return {
    raw,
    stageDates,
    stageKinds: stages.map((s) => s.kind),
    start: firstActive < 0 ? null : stageDates[firstActive],
    end,
    endAt,
    stageBeforeDone,
    lastMoved,
    blocked: blocked.days,
    blockedNow: blocked.open && end === null,
  };
}

export function derive(items: RawItem[], mapping: Mapping, options: DeriveOptions): Derived {
  const stageByStatus = new Map<string, number>();
  mapping.stages.forEach((stage, i) => stage.statusIds.forEach((id) => stageByStatus.set(id, i)));
  const discardedStatus = new Set(mapping.discardedStatusIds);
  const discardedResolution = new Set(mapping.discardedResolutions.map((r) => r.toLowerCase()));
  const excluded = options.excludedTypes === null ? null : new Set(options.excludedTypes);
  const result: Derived = { items: [], discarded: [], unmapped: [] };

  for (const raw of items) {
    if (excluded ? excluded.has(raw.type) : raw.typeLevel !== 0) continue;
    if (discardedStatus.has(raw.statusId) || (raw.resolution && discardedResolution.has(raw.resolution.toLowerCase()))) {
      result.discarded.push(raw);
    } else if (!stageByStatus.has(raw.statusId)) {
      result.unmapped.push(raw);
    } else {
      const item = deriveItem(raw, mapping, stageByStatus, options.today);
      const tooOld = item.end !== null && options.historyStart !== null && item.end < options.historyStart;
      if (!tooOld) result.items.push(item);
    }
  }
  return result;
}

/**
 * The stage that owns a day of a started item: where the item is at the end of the day, except that
 * the finishing day belongs to the stage it finished from.
 */
export function stageOn(item: Item, day: Day): number | null {
  if (item.start === null || day < item.start || (item.end !== null && day > item.end)) return null;
  if (item.end === day) {
    const before = item.stageBeforeDone;
    return before !== null && item.stageKinds[before] === 'active' ? before : item.stageKinds.indexOf('active');
  }
  for (let k = item.stageDates.length - 1; k >= 0; k--) {
    const date = item.stageDates[k];
    if (item.stageKinds[k] !== 'done' && date !== null && date <= day) return k;
  }
  return null;
}

export function daysPerStage(item: Item, today: Day): number[] {
  const counts = item.stageKinds.map(() => 0);
  if (item.start === null) return counts;
  for (let day = item.start; day <= (item.end ?? today); day++) {
    const stage = stageOn(item, day);
    if (stage !== null) counts[stage]++;
  }
  return counts;
}
