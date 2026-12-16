import { dayParts, type Day } from './days.ts';
import type { Item } from './derive.ts';
import type { AgingPoint, CycleTimePoint } from './flow.ts';
import { average, percentileAtMost } from './percentiles.ts';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const round = (n: number) => Math.round(n * 10) / 10;
const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
const direction = (percent: number) => (Math.abs(percent) < 5 ? 'about the same' : percent > 0 ? `up ${percent}%` : `down ${-percent}%`);

export function cycleTimeInsights(points: CycleTimePoint[]): string[] {
  if (!points.length) return ['No finished items in this selection.'];
  const days = points.map((p) => p.days);
  const sentences = [
    `50% of items finish in ${plural(percentileAtMost(days, 50)!, 'day')} or less, 85% in ${plural(percentileAtMost(days, 85)!, 'day')} or less.`,
  ];

  const byType = new Map<string, number[]>();
  for (const p of points) byType.set(p.item.raw.type, [...(byType.get(p.item.raw.type) ?? []), p.days]);
  const types = [...byType]
    .filter(([, values]) => values.length >= 3)
    .map(([type, values]) => ({ type, p85: percentileAtMost(values, 85)! }))
    .sort((a, b) => a.p85 - b.p85);
  if (types.length > 1) {
    const [fast, slow] = [types[0], types[types.length - 1]];
    sentences.push(`Fastest type: ${fast.type} (85% within ${plural(fast.p85, 'day')}). Slowest: ${slow.type} (${plural(slow.p85, 'day')}).`);
  }

  // A trend needs 60 days of data and at least ten items in each of the two 30-day windows.
  const last = points.reduce((max, p) => Math.max(max, p.end), -Infinity);
  const first = points.reduce((min, p) => Math.min(min, p.end), Infinity);
  const recent = points.filter((p) => p.end > last - 30).map((p) => p.days);
  const earlier = points.filter((p) => p.end <= last - 30 && p.end > last - 60).map((p) => p.days);
  if (last - first >= 59 && recent.length >= 10 && earlier.length >= 10) {
    const percent = change(percentileAtMost(recent, 85)!, percentileAtMost(earlier, 85)!)!;
    sentences.push(`85th percentile over the last 30 days: ${direction(percent)} against the 30 days before.`);
  }

  const blocked = points.filter((p) => [...p.item.blocked].some((d) => d >= p.item.start! && d <= p.end));
  if (blocked.length) {
    const others = points.filter((p) => !blocked.includes(p)).map((p) => p.days);
    const gap = others.length ? round(average(blocked.map((p) => p.days))! - average(others)!) : 0;
    sentences.push(
      `${Math.round((blocked.length / points.length) * 100)}% of items were blocked at some point${gap > 0 ? ` and took ${plural(gap, 'day')} longer on average` : ''}.`,
    );
  }
  return sentences;
}

export function agingInsights(points: AgingPoint[], context: { p85: number | null; stalledAfter: number; today: Day }): string[] {
  if (!points.length) return ['Nothing is in progress in this selection.'];
  const ages = points.map((p) => p.age);
  const sentences = [`${plural(points.length, 'item')} in progress, ${plural(round(average(ages)!), 'day')} old on average.`];
  if (context.p85 !== null) {
    const past = points.filter((p) => p.age > context.p85!).length;
    sentences.push(
      past
        ? `${plural(past, 'item')} already older than 85% of finished items (${plural(context.p85, 'day')}).`
        : `Nothing is older than 85% of finished items (${plural(context.p85, 'day')}).`,
    );
  }
  const stalled = points.filter((p) => context.today - p.item.lastMoved > context.stalledAfter).length;
  if (stalled) sentences.push(`${plural(stalled, 'item')} with no stage change for more than ${plural(context.stalledAfter, 'day')}.`);
  const blocked = points.filter((p) => p.item.blockedNow).length;
  if (blocked) sentences.push(`${plural(blocked, 'item')} blocked right now.`);
  return sentences;
}

export function wipInsights(counts: number[], ideal: { min?: number; max?: number }): string[] {
  if (!counts.length) return ['No work in progress data in this period.'];
  const low = percentileAtMost(counts, 15)!;
  const high = percentileAtMost(counts, 85)!;
  const sentences = [`Median WIP is ${percentileAtMost(counts, 50)}. On 70% of days it was between ${low} and ${high}.`];
  if (ideal.min !== undefined || ideal.max !== undefined) {
    const above = counts.filter((c) => ideal.max !== undefined && c > ideal.max).length;
    const inside = counts.filter((c) => c >= (ideal.min ?? 0) && c <= (ideal.max ?? Infinity)).length;
    if (ideal.max !== undefined) sentences.push(`Above the target on ${Math.round((above / counts.length) * 100)}% of days.`);
    sentences.push(`Within the target on ${Math.round((inside / counts.length) * 100)}% of days.`);
  }
  const recent = average(counts.slice(-30))!;
  const earlier = average(counts.slice(-60, -30));
  const percent = earlier === null ? null : change(recent, earlier);
  sentences.push(`Average over the last 30 days: ${round(recent)}${percent === null ? '' : `, ${direction(percent)} on the 30 before`}.`);
  const spread = high - low;
  sentences.push(spread <= Math.max(2, recent * 0.3) ? 'WIP has been stable.' : 'WIP has been swinging widely.');
  return sentences;
}

export function wipAgeInsights(series: { day: Day; items: Item[]; totalAge: number }[]): string[] {
  const now = series[series.length - 1];
  if (!now?.items.length) return ['Nothing is in progress at the end of this period.'];
  const oldest = now.items.reduce((a, b) => (b.start! < a.start! ? b : a));
  const sentences = [
    `${plural(now.items.length, 'item')} in progress, total age ${plural(now.totalAge, 'day')}, average ${round(now.totalAge / now.items.length)}.`,
    `Oldest: ${oldest.raw.key}, ${plural(now.day - oldest.start! + 1, 'day')}.`,
  ];
  const averages = series.map((s) => (s.items.length ? s.totalAge / s.items.length : 0));
  const recent = average(averages.slice(-14))!;
  const earlier = average(averages.slice(-28, -14));
  const percent = earlier === null ? null : change(recent, earlier);
  if (percent !== null) sentences.push(`Average age over the last 14 days: ${direction(percent)} on the 14 before.`);
  return sentences;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function throughputInsights(series: { day: Day; items: Item[] }[]): string[] {
  const delivered = series.flatMap((d) => d.items);
  if (!delivered.length) return ['No items finished in this period.'];
  const perWeek = (delivered.length / series.length) * 7;
  const sentences = [`${plural(delivered.length, 'item')} finished, about ${round(perWeek)} per week.`];
  const weekdays = new Array<number>(7).fill(0);
  for (const d of series) weekdays[dayParts(d.day).weekday] += d.items.length;
  const best = weekdays.indexOf(Math.max(...weekdays));
  sentences.push(`Most items finish on a ${WEEKDAYS[best]} (${Math.round((weekdays[best] / delivered.length) * 100)}%).`);
  const types = new Map<string, number>();
  for (const item of delivered) types.set(item.raw.type, (types.get(item.raw.type) ?? 0) + 1);
  const mix = [...types].sort((a, b) => b[1] - a[1]).slice(0, 3);
  sentences.push(`Work mix: ${mix.map(([type, n]) => `${type} ${n} (${Math.round((n / delivered.length) * 100)}%)`).join(', ')}.`);
  return sentences;
}

/** Unfinished started work that is old, stalled or blocked. */
export function attention(items: Item[], context: { p85: number | null; stalledAfter: number; today: Day }) {
  return items
    .filter((i) => i.start !== null && i.end === null)
    .map((item) => {
      const age = context.today - item.start! + 1;
      const still = context.today - item.lastMoved;
      const reasons = [
        ...(context.p85 !== null && age > context.p85 ? ['Older than 85% of finished items'] : []),
        ...(still > context.stalledAfter ? [`No stage change for ${plural(still, 'day')}`] : []),
        ...(item.blockedNow ? ['Blocked'] : []),
      ];
      return { item, age, reasons };
    })
    .filter((row) => row.reasons.length > 0)
    .sort((a, b) => b.reasons.length - a.reasons.length || b.age - a.age);
}
