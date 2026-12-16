import { bucket, movingAverage, throughputByDay, throughputInsights, type Unit } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { monthName, shortDay } from '../format.ts';
import { useApp, useViewData, useOption } from '../state.tsx';
import { itemsTooltip, NumberField, SelectField, Toggle } from './common.tsx';
import { META } from './meta.ts';

export function Throughput() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { openItems } = useApp();
  const [unit, setUnit] = useOption<Unit>('unit', 'week');
  const [showAverage, setShowAverage] = useOption('showAverage', true);
  const [window, setWindow] = useOption<number | ''>('window', 10);
  const [cursor, setCursor] = useOption('cursor', false);

  const daily = throughputByDay(items, range.from, range.to);
  const buckets = bucket(daily, unit);
  const average = movingAverage(buckets.map((b) => b.count), Number(window) || 10);
  const label = (day: number) => (unit === 'month' ? monthName(day) : unit === 'week' ? `Week of ${shortDay(day)}` : shortDay(day));

  return (
    <ViewFrame
      title={META.throughput.title}
      subtitle={META.throughput.subtitle}
      local={local}
      insights={throughputInsights(daily)}
      empty={buckets.some((b) => b.count) ? null : 'No item finished in this period with these filters.'}
      help={<p>How many items were finished in each day, week or month. Look for how steady it is more than how high. Click a bar to see what was delivered. The first and last bars may cover only part of a week or month.</p>}
      options={
        <>
          <SelectField label="Per" value={unit} onChange={setUnit} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} />
          <Toggle label="Moving average" checked={showAverage} onChange={setShowAverage} />
          {showAverage && <NumberField label="Over (bars)" min={1} value={window} onChange={setWindow} />}
          <Toggle label="Cursor" checked={cursor} onChange={setCursor} />
        </>
      }
    >
      <Chart
        name="throughput"
        onItemClick={(p) => {
          const picked = buckets[p.dataIndex];
          if (picked) openItems(`Finished: ${label(picked.day)}`, picked.items);
        }}
        option={(theme) => ({
          grid: { left: 56, right: 24, top: 40, bottom: 66 },
          xAxis: { type: 'category', data: buckets.map((b) => label(b.day)), axisLabel: { hideOverlap: true } },
          yAxis: { type: 'value', name: 'Items', minInterval: 1, axisPointer: { show: cursor, snap: false } },
          dataZoom: [{ type: 'slider', height: 22, bottom: 8 }],
          legend: showAverage ? { top: 4, left: 8 } : undefined,
          tooltip: { formatter: (p: any) => (p.seriesName === 'Finished' ? itemsTooltip(`${label(buckets[p.dataIndex].day)}: ${p.value}`, buckets[p.dataIndex].items) : `Average: ${p.value}`) },
          series: [
            { type: 'bar', name: 'Finished', data: buckets.map((b) => b.count), barMaxWidth: 36, itemStyle: { borderRadius: [4, 4, 0, 0] } },
            ...(showAverage
              ? [{ type: 'line', name: 'Moving average', color: theme.series[1], symbol: 'none', lineStyle: { width: 2 }, data: average.map((v) => (v === null ? null : Math.round(v * 10) / 10)) }]
              : []),
          ],
        })}
      />
    </ViewFrame>
  );
}
