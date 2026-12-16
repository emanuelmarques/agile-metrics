import { cfd, cfdSummary } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { escapeHtml } from '../format.ts';
import { useViewData, useOption } from '../state.tsx';
import { dayAxis, dayTitle, slider, Toggle, useZoom } from './common.tsx';
import { META } from './meta.ts';

const rate = (n: number) => `${Math.round(n * 7 * 10) / 10} per week`;
const days = (n: number | null) => (n === null ? '–' : `${Math.round(n * 10) / 10} days`);

export function Cfd() {
  const local = useLocalControls();
  const { items, range, mapping } = useViewData(local);
  const [zoom, setZoom] = useZoom(range);
  const [smooth, setSmooth] = useOption('smooth', false);
  const [legend, setLegend] = useOption('legend', true);
  const [rates, setRates] = useOption('rates', false);

  const stages = mapping.stages;
  const series = cfd(items, stages.length, range.from, range.to);
  const summary = cfdSummary(items, stages.length, zoom.from, zoom.to);
  // Work finished before the period would flatten every other band, so it is left out.
  const before = series[0]?.entered[stages.length - 1] ?? 0;
  const height = (entered: number[], i: number) => entered[i] - (entered[i + 1] ?? before);
  const firstActive = stages.findIndex((s) => s.kind === 'active');
  const firstDone = stages.findIndex((s) => s.kind === 'done');

  return (
    <ViewFrame
      title={META.cfd.title}
      subtitle={META.cfd.subtitle}
      local={local}
      empty={items.length ? null : 'No items match this selection.'}
      help={<p>A band per stage, stacked over time. The height of a band is how many items are in that stage; a band that keeps getting wider is a queue building up. The finished band counts from the start of the period. Click a name in the legend to hide it.</p>}
      options={
        <>
          <Toggle label="Smooth" checked={smooth} onChange={setSmooth} />
          <Toggle label="Legend" checked={legend} onChange={setLegend} />
          <Toggle label="Arrival and departure rates" checked={rates} onChange={setRates} />
        </>
      }
    >
      <Chart
        name="cumulative-flow"
        height={480}
        onZoom={setZoom}
        option={(theme) => {
          const colour = (i: number) => (stages[i].kind === 'not_started' ? theme.neutral : theme.series[i % theme.series.length]);
          const rateLine = (name: string, stage: number, dashed: 'dashed' | 'dotted') => ({
            type: 'line',
            name,
            color: theme.text,
            symbol: 'circle',
            symbolSize: 6,
            lineStyle: { type: dashed, width: 2 },
            data: [zoom.from, zoom.to].map((day) => [day, (series.find((s) => s.day === day)?.entered[stage] ?? before) - before]),
          });
          return {
            grid: { left: 56, right: 24, top: legend ? 72 : 40, bottom: 66 },
            legend: legend ? { top: 30, left: 8 } : undefined,
            xAxis: dayAxis(range),
            yAxis: { type: 'value', name: 'Items' },
            dataZoom: slider(zoom),
            tooltip: {
              trigger: 'axis',
              formatter: (p: any) => {
                const day = series.find((s) => s.day === p[0].value[0]);
                if (!day) return '';
                const rows = stages.map((s, i) => `${escapeHtml(s.name)}: ${height(day.entered, i)}`);
                return `<strong>${dayTitle(day.day)}</strong><br>${rows.join('<br>')}`;
              },
            },
            series: [
              // Stacked from the finished stage upwards, as the eye expects.
              ...stages.map((_, k) => stages.length - 1 - k).map((i) => ({
                type: 'line',
                name: stages[i].name,
                stack: 'flow',
                smooth,
                symbol: 'none',
                color: colour(i),
                lineStyle: { width: 1, color: theme.surface },
                areaStyle: { opacity: 0.9 },
                data: series.map((s) => [s.day, height(s.entered, i)]),
              })),
              ...(rates && firstActive >= 0 && firstDone >= 0 ? [rateLine('Arrival rate', firstActive, 'dashed'), rateLine('Departure rate', firstDone, 'dotted')] : []),
            ],
          };
        }}
      />
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th></th>
              <th className="number">Arrival rate</th>
              <th className="number">Throughput</th>
              <th className="number">Average WIP</th>
              <th className="number">Cycle time (approx.)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Whole system</th>
              <td className="number">{rate(summary.arrivalRate)}</td>
              <td className="number">{rate(summary.throughput)}</td>
              <td className="number">{Math.round(summary.averageWip * 10) / 10}</td>
              <td className="number">{days(summary.cycleTime)}</td>
            </tr>
            {stages.map((stage, i) =>
              stage.kind === 'active' ? (
                <tr key={stage.id}>
                  <th scope="row">{stage.name}</th>
                  <td></td>
                  <td></td>
                  <td className="number">{Math.round(summary.perStage[i].wip * 10) / 10}</td>
                  <td className="number">{days(summary.perStage[i].cycleTime)}</td>
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
      </div>
    </ViewFrame>
  );
}
