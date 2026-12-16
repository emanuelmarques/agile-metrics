import { cycleTimes, processBehaviour, toDay, type SignalRule } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { escapeHtml, shortDay } from '../format.ts';
import { useApp, useViewData, useOption } from '../state.tsx';
import { percentileLines, Toggle } from './common.tsx';
import { META } from './meta.ts';

const RULES: Record<SignalRule, string> = {
  large: 'Outside the limits',
  moderate: 'Two of three close to a limit',
  moderateSustained: 'Four of five well off the average',
  smallSustained: 'Eight in a row on one side of the average',
};

const round = (n: number) => Math.round(n * 10) / 10;

export function ProcessBehaviour() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { openItems } = useApp();
  const [includeBlocked, setIncludeBlocked] = useOption('includeBlocked', true);
  const [from, setFrom] = useOption('from', '');
  const [to, setTo] = useOption('to', '');
  const meta = META['process-behaviour'];

  const points = [...cycleTimes(items, range, includeBlocked)].sort((a, b) => a.end - b.end || a.item.raw.key.localeCompare(b.item.raw.key, 'en', { numeric: true }));
  const values = points.map((p) => p.days);

  let baseline: [number, number] | undefined;
  let baselineProblem = '';
  if (from && to) {
    const inside = points.flatMap((p, i) => (p.end >= toDay(from) && p.end <= toDay(to) ? [i] : []));
    if (inside.length >= 2) baseline = [inside[0], inside[inside.length - 1]];
    else baselineProblem = 'The baseline dates hold fewer than two finished items, so the whole period is used.';
  }
  const result = processBehaviour(values, baseline);
  const signals = new Map(result?.signals.map((s) => [s.index, s.rule]));

  const insights = !result
    ? []
    : signals.size === 0
      ? ['No signals: the variation looks like the normal noise of this process.']
      : [
          `${signals.size} of ${values.length} items are signals: something unusual happened.`,
          `The last signal is ${points[result.signals[result.signals.length - 1].index].item.raw.key}.`,
        ];
  if (result) insights.push(`An item usually takes between ${round(result.lower)} and ${round(result.upper)} days; the average is ${round(result.mean)}.`);

  const xAxis = {
    type: 'category',
    data: points.map((p) => shortDay(p.end)),
    axisLabel: { hideOverlap: true },
  };
  const click = (p: any) => {
    const point = points[p.dataIndex];
    if (point) openItems(point.item.raw.key, [point.item]);
  };

  return (
    <ViewFrame
      title={meta.title}
      subtitle={meta.subtitle}
      local={local}
      insights={insights}
      empty={result ? null : 'At least two finished items are needed in this period.'}
      help={
        <p>
          Each point is the cycle time of one finished item, in the order they finished. The limits show the range that normal variation produces. A
          red diamond is a signal worth investigating; everything else is noise. The lower chart shows the change from one item to the next.
        </p>
      }
      options={
        <>
          <label>
            Baseline from
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            to
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <Toggle label="Include blocked time" checked={includeBlocked} onChange={setIncludeBlocked} />
        </>
      }
    >
      {baselineProblem && <p className="warning">{baselineProblem}</p>}
      {result && (
        <>
          <Chart
            name="process-behaviour"
            onItemClick={click}
            option={(theme) => ({
              grid: { left: 56, right: 96, top: 40, bottom: 66 },
              xAxis,
              yAxis: { type: 'value', name: 'Cycle time (days)' },
              dataZoom: [{ type: 'slider', height: 22, bottom: 8 }],
              tooltip: {
                formatter: (p: any) => {
                  const point = points[p.dataIndex];
                  const rule = signals.get(p.dataIndex);
                  return `<strong>${escapeHtml(point.item.raw.key)}</strong><br>${point.days} day(s), finished ${shortDay(point.end)}${rule ? `<br>Signal: ${RULES[rule]}` : ''}`;
                },
              },
              series: [
                {
                  type: 'line',
                  // Every point matters here, however crowded the axis is.
                  showAllSymbol: true,
                  lineStyle: { width: 1 },
                  data: values.map((value, i) =>
                    signals.has(i) ? { value, symbol: 'diamond', symbolSize: 12, itemStyle: { color: theme.critical } } : { value, symbol: 'circle', symbolSize: 7 },
                  ),
                  markLine: percentileLines([
                    { value: round(result.upper), label: `Upper ${round(result.upper)}`, color: theme.muted },
                    { value: round(result.mean), label: `Average ${round(result.mean)}`, color: theme.text, strong: true },
                    { value: round(result.lower), label: `Lower ${round(result.lower)}`, color: theme.muted },
                  ]),
                },
              ],
            })}
          />
          <Chart
            name="moving-range"
            height={260}
            onItemClick={click}
            option={(theme) => ({
              grid: { left: 56, right: 96, top: 40, bottom: 32 },
              xAxis,
              yAxis: { type: 'value', name: 'Moving range (days)' },
              tooltip: { trigger: 'axis', formatter: (p: any) => `${escapeHtml(points[p[0].dataIndex].item.raw.key)}: ${p[0].value ?? '–'}` },
              series: [
                {
                  type: 'line',
                  // Every point matters here, however crowded the axis is.
                  showAllSymbol: true,
                  color: theme.series[6],
                  symbol: 'circle',
                  symbolSize: 5,
                  lineStyle: { width: 1 },
                  data: result.mr,
                  markLine: percentileLines([
                    { value: round(result.mrUpper), label: `Upper ${round(result.mrUpper)}`, color: theme.muted },
                    { value: round(result.mrMean), label: `Average ${round(result.mrMean)}`, color: theme.text, strong: true },
                  ]),
                },
              ],
            })}
          />
        </>
      )}
    </ViewFrame>
  );
}
