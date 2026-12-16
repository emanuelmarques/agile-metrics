import { wipAgeInsights, wipByDay } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { useApp, useViewData, useOption } from '../state.tsx';
import { dayAxis, dayTitle, grid, slider, Toggle, useZoom } from './common.tsx';
import { META } from './meta.ts';

export function WorkItemAge() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { openItems } = useApp();
  const [zoom, setZoom] = useZoom(range);
  const [showAverage, setAverage] = useOption('showAverage', true);
  const [showTotal, setTotal] = useOption('showTotal', true);

  const series = wipByDay(items, range.from, range.to);
  const visible = series.filter((s) => s.day >= zoom.from && s.day <= zoom.to);
  // Average and total have different scales, so each gets its own chart.
  const charts = [
    { on: showAverage, name: 'Average age (days)', value: (s: (typeof series)[number]) => (s.items.length ? Math.round((s.totalAge / s.items.length) * 10) / 10 : 0), colour: 0 },
    { on: showTotal, name: 'Total age (days)', value: (s: (typeof series)[number]) => s.totalAge, colour: 6 },
  ];

  return (
    <ViewFrame
      title={META['work-item-age'].title}
      subtitle={META['work-item-age'].subtitle}
      local={local}
      insights={wipAgeInsights(visible)}
      empty={series.some((s) => s.items.length) ? null : 'Nothing was in progress in this period with these filters.'}
      help={<p>For each day, how old the work in progress was. A rising line means items are staying open longer, often a sign of too much started at once. Click a point to see the items open that day.</p>}
      options={
        <>
          <Toggle label="Average age" checked={showAverage} onChange={setAverage} />
          <Toggle label="Total age" checked={showTotal} onChange={setTotal} />
        </>
      }
    >
      {charts.filter((c) => c.on).map((chart) => (
        <Chart
          key={chart.name}
          name={`work-item-age-${chart.colour === 0 ? 'average' : 'total'}`}
          height={300}
          onZoom={setZoom}
          onItemClick={(p) => {
            const day = series.find((s) => s.day === p.value?.[0]);
            if (day) openItems(`In progress on ${dayTitle(day.day)}`, day.items);
          }}
          option={(theme) => ({
            grid,
            xAxis: dayAxis(range),
            yAxis: { type: 'value', name: chart.name },
            dataZoom: slider(zoom),
            tooltip: { trigger: 'axis', formatter: (p: any) => `${dayTitle(p[0].value[0])}<br>${chart.name}: ${p[0].value[1]}` },
            series: [{ type: 'line', name: chart.name, color: theme.series[chart.colour], symbol: 'circle', symbolSize: 6, lineStyle: { width: 2 }, data: series.map((s) => [s.day, chart.value(s)]) }],
          })}
        />
      ))}
    </ViewFrame>
  );
}
