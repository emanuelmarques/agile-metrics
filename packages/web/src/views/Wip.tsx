import { daysPerStage, movingAverage, wipByDay, wipInsights } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { useApp, useViewData, useOption } from '../state.tsx';
import { dayAxis, dayTitle, grid, NumberField, slider, Toggle, useZoom } from './common.tsx';
import { META } from './meta.ts';

export function Wip() {
  const local = useLocalControls();
  const { items, range, mapping } = useViewData(local);
  const { openItems, controls, today } = useApp();
  const [zoom, setZoom] = useZoom(range);
  const [showAverage, setShowAverage] = useOption('showAverage', true);
  const [window, setWindow] = useOption<number | ''>('window', 14);
  const [cursor, setCursor] = useOption('cursor', false);

  const series = wipByDay(items, range.from, range.to);
  const visible = series.filter((s) => s.day >= zoom.from && s.day <= zoom.to).map((s) => s.items.length);
  const average = movingAverage(series.map((s) => s.items.length), Number(window) || 14);
  const { min, max } = controls.idealWip;

  return (
    <ViewFrame
      title={META.wip.title}
      subtitle={META.wip.subtitle}
      local={local}
      insights={wipInsights(visible, controls.idealWip)}
      empty={series.some((s) => s.items.length) ? null : 'Nothing was in progress in this period with these filters.'}
      help={<p>The number of items in progress at the end of each day. Keeping it low and steady usually shortens cycle times. Set a target with "Target WIP" above. Click a point to see the items and how long they spent in each stage.</p>}
      options={
        <>
          <Toggle label="Moving average" checked={showAverage} onChange={setShowAverage} />
          {showAverage && <NumberField label="Over (days)" min={1} value={window} onChange={setWindow} />}
          <Toggle label="Cursor" checked={cursor} onChange={setCursor} />
        </>
      }
    >
      <Chart
        name="wip"
        onZoom={setZoom}
        onItemClick={(p) => {
          const day = series.find((s) => s.day === p.value?.[0]);
          if (!day) return;
          openItems(
            `In progress on ${dayTitle(day.day)}`,
            day.items.map((item) => ({
              item,
              note: daysPerStage(item, today)
                .flatMap((days, i) => (days ? [`${mapping.stages[i].name}: ${days}d`] : []))
                .join(', '),
            })),
          );
        }}
        option={(theme) => ({
          grid,
          xAxis: dayAxis(range),
          yAxis: { type: 'value', name: 'Items in progress', minInterval: 1, axisPointer: { show: cursor, snap: false } },
          dataZoom: slider(zoom),
          legend: showAverage ? { top: 4, left: 8 } : undefined,
          tooltip: { trigger: 'axis', formatter: (p: any) => `${dayTitle(p[0].value[0])}<br>${p.map((s: any) => `${s.seriesName}: ${s.value[1]}`).join('<br>')}` },
          series: [
            {
              type: 'line',
              name: 'WIP',
              step: 'end',
              symbol: 'circle',
              symbolSize: 5,
              lineStyle: { width: 2 },
              data: series.map((s) => [s.day, s.items.length]),
              // With both bounds the target is a band; with one, a line.
              markArea:
                min !== undefined && max !== undefined
                  ? { silent: true, itemStyle: { color: theme.good, opacity: 0.15 }, data: [[{ yAxis: min, name: 'Target' }, { yAxis: max }]] }
                  : undefined,
              markLine: {
                symbol: 'none',
                silent: true,
                data: [min, max].flatMap((value) =>
                  value === undefined ? [] : [{ yAxis: value, lineStyle: { color: theme.warning, width: 2 }, label: { formatter: `Target ${value}`, color: theme.muted } }],
                ),
              },
            },
            ...(showAverage
              ? [{ type: 'line', name: 'Moving average', color: theme.series[1], symbol: 'none', lineStyle: { width: 2 }, data: series.flatMap((s, i) => (average[i] === null ? [] : [[s.day, Math.round(average[i]! * 10) / 10]])) }]
              : []),
          ],
        })}
      />
    </ViewFrame>
  );
}
