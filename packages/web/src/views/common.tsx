import { fieldValues, type Day, type Item } from '@agile/core';
import { useState, type ReactNode } from 'react';
import { escapeHtml, longDay, shortDay } from '../format.ts';
import type { Theme } from '../theme.ts';
import { useFields } from '../components/Filters.tsx';

export interface Range {
  from: Day;
  to: Day;
}

/** A range picked on the chart itself. It is forgotten when the period changes. */
export function useZoom(range: Range): [Range, (zoom: [number, number]) => void] {
  const [zoom, setZoom] = useState<{ key: string; range: Range } | null>(null);
  const key = `${range.from}:${range.to}`;
  return [zoom?.key === key ? zoom.range : range, ([from, to]) => setZoom({ key, range: { from, to } })];
}

export const dayAxis = (range: Range) => ({
  type: 'value',
  min: range.from,
  max: range.to,
  minInterval: 1,
  splitLine: { show: false },
  axisLabel: { formatter: (day: number) => shortDay(Math.round(day)), hideOverlap: true },
});

export const slider = (zoom: Range) => [
  {
    type: 'slider',
    filterMode: 'none',
    startValue: zoom.from,
    endValue: zoom.to,
    height: 22,
    bottom: 8,
    labelFormatter: (day: number) => shortDay(Math.round(day)),
  },
];

export const grid = { left: 56, right: 80, top: 40, bottom: 66 };

export function percentileLines(lines: { value: number; label: string; color: string; strong?: boolean }[]) {
  return {
    symbol: 'none',
    silent: true,
    data: lines.map((line) => ({
      yAxis: line.value,
      lineStyle: { color: line.color, type: line.strong ? 'solid' : 'dashed', width: line.strong ? 2 : 1 },
      label: { formatter: line.label, position: 'end', color: line.color },
    })),
  };
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function NumberField({ label, value, min = 0, step = 1, onChange }: { label: string; value: number | ''; min?: number; step?: number; onChange: (value: number | '') => void }) {
  return (
    <label>
      {label}
      <input type="number" min={min} step={step} value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
    </label>
  );
}

export function SelectField<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>{name}</option>
        ))}
      </select>
    </label>
  );
}

export function ColorBy({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const fields = useFields();
  return <SelectField label="Colour by" value={value} onChange={onChange} options={[['', 'Nothing'], ...fields.map((f): [string, string] => [f.id, f.name])]} />;
}

/**
 * Dot colour by attribute. Only three colours stay distinguishable on a scatter of dots,
 * so the three most common values get one each and the rest share grey.
 */
export function colourGroups(items: Item[], field: string, theme: Theme) {
  if (!field) return { groups: ['Items'], colour: () => theme.series[0], of: () => 'Items' };
  const counts = new Map<string, number>();
  for (const item of items) for (const v of fieldValues(item.raw, field)) counts.set(v, (counts.get(v) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([v]) => v);
  const groups = counts.size > top.length ? [...top, 'Other'] : top;
  return {
    groups,
    of: (item: Item) => fieldValues(item.raw, field).find((v) => top.includes(v)) ?? 'Other',
    colour: (group: string) => (group === 'Other' ? theme.neutral : theme.series[top.indexOf(group)]),
  };
}

export function itemsTooltip(heading: string, items: Item[]): string {
  const keys = items.slice(0, 8).map((i) => escapeHtml(`${i.raw.key} ${i.raw.summary.slice(0, 40)}`));
  return [`<strong>${escapeHtml(heading)}</strong>`, ...keys, ...(items.length > 8 ? [`and ${items.length - 8} more`] : [])].join('<br>');
}

export const dayTitle = longDay;

export function Help({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
}
