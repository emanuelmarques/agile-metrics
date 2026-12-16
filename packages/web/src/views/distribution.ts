import type { Theme } from '../theme.ts';

/** A vertical marker on a bar chart, at the position of one bar. */
export interface Marker {
  index: number;
  label: string;
}

/** Markers on the same bar are written as one, and neighbours are stepped so labels do not collide. */
export function markers(list: Marker[], theme: Theme) {
  const byIndex = new Map<number, string[]>();
  for (const marker of list) byIndex.set(marker.index, [...(byIndex.get(marker.index) ?? []), marker.label]);
  return {
    symbol: 'none',
    silent: true,
    data: [...byIndex]
      .sort((a, b) => a[0] - b[0])
      .map(([index, labels], i) => ({
        xAxis: index,
        lineStyle: { color: theme.muted, type: 'dashed', width: 1 },
        label: { formatter: labels.join(' · '), position: 'end', distance: 4 + (i % 4) * 14, color: theme.text, fontSize: 11 },
      })),
  };
}

/** Counts per bar, with optional markers. */
export function distribution(
  { labels, counts, lines, xName, yName }: { labels: string[]; counts: number[]; lines: Marker[]; xName: string; yName: string },
  theme: Theme,
) {
  return {
    grid: { left: 56, right: 24, top: 96, bottom: 56 },
    xAxis: { type: 'category', data: labels, name: xName, nameLocation: 'middle', nameGap: 32, axisLabel: { hideOverlap: true } },
    yAxis: { type: 'value', name: yName, minInterval: 1 },
    tooltip: { trigger: 'item', formatter: (p: any) => `${xName}: ${labels[p.dataIndex]}<br>${yName}: ${p.value}` },
    series: [{ type: 'bar', data: counts, barCategoryGap: '15%', itemStyle: { borderRadius: [4, 4, 0, 0] }, markLine: markers(lines, theme) }],
  };
}

/** A small companion chart: percentages kept apart from counts, so there is only one scale per chart. */
export function percentages(labels: string[], values: number[], name: string, theme: Theme) {
  return {
    grid: { left: 56, right: 24, top: 40, bottom: 32 },
    xAxis: { type: 'category', data: labels, axisLabel: { hideOverlap: true } },
    yAxis: { type: 'value', name, min: 0, max: 100 },
    tooltip: { trigger: 'axis', formatter: (p: any) => `${labels[p[0].dataIndex]}: ${p[0].value}%` },
    series: [{ type: 'line', data: values, color: theme.series[1], symbol: 'circle', symbolSize: 5, lineStyle: { width: 2 } }],
  };
}
