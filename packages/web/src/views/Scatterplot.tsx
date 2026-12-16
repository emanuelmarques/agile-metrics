import { cycleTimeInsights, cycleTimes, percentileAtMost, type CycleTimePoint, type Item } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { useApp, useViewData, useOption } from '../state.tsx';
import { ColorBy, colourGroups, dayAxis, dayTitle, grid, itemsTooltip, NumberField, percentileLines, SelectField, slider, Toggle, useZoom } from './common.tsx';
import { META } from './meta.ts';

const UNITS = { day: 1, week: 7, month: 30 };
type Unit = keyof typeof UNITS;
type Trend = 'none' | 'average' | '50' | '70' | '85' | '95';

export function Scatterplot() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { openItems } = useApp();
  const [zoom, setZoom] = useZoom(range);
  const [shown, setShown] = useOption('shown', [50, 85, 95]);
  const [custom, setCustom] = useOption<(number | '')[]>('custom', ['', '']);
  const [sle, setSle] = useOption('sle', '85');
  const [includeBlocked, setIncludeBlocked] = useOption('includeBlocked', true);
  const [unit, setUnit] = useOption<Unit>('unit', 'day');
  const [colorBy, setColorBy] = useOption('colorBy', '');
  const [trend, setTrend] = useOption<Trend>('trend', 'none');
  const [interval, setInterval] = useOption<number | ''>('interval', 14);

  const inUnit = (days: number) => Math.ceil(days / UNITS[unit]);
  const all = cycleTimes(items, range, includeBlocked);
  const points = all.filter((p) => p.end >= zoom.from && p.end <= zoom.to);
  const days = points.map((p) => p.days);
  const percentiles = [...new Set([...shown, ...custom.filter((p): p is number => typeof p === 'number' && p >= 1 && p <= 99)])].sort((a, b) => a - b);

  const trendPoints: [number, number][] = [];
  if (trend !== 'none') {
    const width = Math.max(1, Number(interval) || 14);
    for (let start = zoom.from; start <= zoom.to; start += width) {
      const window = all.filter((p) => p.end >= start && p.end < start + width).map((p) => p.days);
      if (!window.length) continue;
      const value = trend === 'average' ? window.reduce((a, b) => a + b, 0) / window.length : percentileAtMost(window, Number(trend))!;
      trendPoints.push([Math.min(start + (width - 1) / 2, zoom.to), Math.round((value / UNITS[unit]) * 10) / 10]);
    }
  }

  return (
    <ViewFrame
      title={META['cycle-time-scatterplot'].title}
      subtitle={META['cycle-time-scatterplot'].subtitle}
      local={local}
      insights={cycleTimeInsights(points)}
      empty={all.length ? null : 'No item finished in this period with these filters.'}
      help={
        <p>
          Each dot is a finished item: the date it finished against how long it took. A line marked 85% means that 85% of the items took that long or less.
          Dots high above the lines are worth a conversation. Click a dot to see its items.
        </p>
      }
      options={
        <>
          {[50, 70, 85, 95].map((p) => (
            <Toggle key={p} label={`${p}%`} checked={shown.includes(p)} onChange={(on) => setShown(on ? [...shown, p] : shown.filter((x) => x !== p))} />
          ))}
          <NumberField label="Custom %" min={1} value={custom[0]} onChange={(v) => setCustom([v, custom[1]])} />
          <NumberField label="Custom %" min={1} value={custom[1]} onChange={(v) => setCustom([custom[0], v])} />
          <SelectField label="Service level" value={sle} onChange={setSle} options={[['', 'None'], ...percentiles.map((p): [string, string] => [String(p), `${p}%`])]} />
          <SelectField label="Trend line" value={trend} onChange={setTrend} options={[['none', 'None'], ['average', 'Average'], ['50', '50%'], ['70', '70%'], ['85', '85%'], ['95', '95%']]} />
          {trend !== 'none' && <NumberField label="Every (days)" min={1} value={interval} onChange={setInterval} />}
          <ColorBy value={colorBy} onChange={setColorBy} />
          <SelectField label="Unit" value={unit} onChange={setUnit} options={[['day', 'Days'], ['week', 'Weeks'], ['month', 'Months']]} />
          <Toggle label="Include blocked time" checked={includeBlocked} onChange={setIncludeBlocked} />
        </>
      }
    >
      <Chart
        name="cycle-time-scatterplot"
        height={480}
        onZoom={setZoom}
        onItemClick={(p) => p.data?.items && openItems(`Finished ${dayTitle(p.data.value[0])}`, p.data.items)}
        option={(theme) => {
          const palette = colourGroups(all.map((p) => p.item), colorBy, theme);
          const series = palette.groups.map((group) => {
            // Items on the same spot share one dot with a count.
            const spots = new Map<string, { value: [number, number]; items: Item[] }>();
            for (const point of all.filter((p: CycleTimePoint) => palette.of(p.item) === group)) {
              const value: [number, number] = [point.end, inUnit(point.days)];
              const spot = spots.get(value.join()) ?? { value, items: [] };
              spot.items.push(point.item);
              spots.set(value.join(), spot);
            }
            return {
              type: 'scatter',
              name: group,
              color: palette.colour(group),
              symbolSize: 9,
              itemStyle: { borderColor: theme.surface, borderWidth: 1 },
              label: { show: true, position: 'top', color: theme.muted, fontSize: 10, formatter: (p: any) => (p.data.items.length > 1 ? p.data.items.length : '') },
              data: [...spots.values()],
            };
          });
          const lines = percentiles.map((p) => ({
            value: inUnit(percentileAtMost(days, p) ?? 0),
            label: `${p}%${String(p) === sle ? ' SLE' : ''}: ${inUnit(percentileAtMost(days, p) ?? 0)}`,
            color: String(p) === sle ? theme.good : theme.muted,
            strong: String(p) === sle,
          }));
          return {
            grid,
            legend: colorBy ? { top: 4, left: 8 } : undefined,
            xAxis: dayAxis(range),
            yAxis: { type: 'value', name: `Cycle time (${unit}s)`, minInterval: 1 },
            dataZoom: slider(zoom),
            tooltip: {
              formatter: (p: any) =>
                p.data?.items ? itemsTooltip(`${dayTitle(p.data.value[0])}: ${p.data.value[1]} ${unit}(s)`, p.data.items) : '',
            },
            series: [
              ...series,
              { type: 'line', silent: true, data: [], markLine: days.length ? percentileLines(lines) : undefined },
              { type: 'line', name: 'Trend', data: trendPoints, color: theme.text, symbol: 'circle', symbolSize: 5, lineStyle: { width: 2 }, tooltip: { show: false } },
            ],
          };
        }}
      />
    </ViewFrame>
  );
}
