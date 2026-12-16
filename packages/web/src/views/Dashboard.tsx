import { attention, cycleTimes, howMany, pace, percentileAtMost, throughputSamples, wipByDay } from '@agile/core';
import { useMemo, useState, type ReactNode } from 'react';
import { Chart } from '../components/Chart.tsx';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { monthName, safeUrl, shortDay } from '../format.ts';
import { useApp, useViewData } from '../state.tsx';
import { dayAxis, dayTitle } from './common.tsx';
import { META } from './meta.ts';

const PERCENTILES = [50, 70, 85, 95];
const STALLED_AFTER = 7;
const BLOCKS = ['Cycle time', 'Next 30 days', 'Work in progress today', 'Started and finished', 'Work item age', 'Needs attention'];

function Figures({ values }: { values: { value: string | number; label: string }[] }) {
  return (
    <div className="figures">
      {values.map((f) => (
        <div key={f.label} className="figure">
          <strong>{f.value}</strong>
          <span>{f.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Dashboard() {
  const { items, range } = useViewData();
  const { openItems, controls, today, historyFrom } = useApp();
  const [hidden, setHidden] = useState<string[]>(() => JSON.parse(localStorage.getItem('dashboardHidden') ?? '[]'));
  const hide = (next: string[]) => {
    setHidden(next);
    localStorage.setItem('dashboardHidden', JSON.stringify(next));
  };

  const finished = cycleTimes(items, range, true).map((p) => p.days);
  const p85 = percentileAtMost(finished, 85);
  const samples = throughputSamples(items, range.from, range.to, today, historyFrom);
  const key = samples.join();
  const forecast = useMemo(() => howMany({ samples, days: 30, trials: 10_000, scale: 1 }), [key]);
  const open = items.filter((i) => i.start !== null && i.end === null);
  const months = pace(items, range.from, Math.min(range.to, today));
  const ages = wipByDay(items, range.from, Math.min(range.to, today));
  const worrying = attention(items, { p85, stalledAfter: STALLED_AFTER, today });
  const { min, max } = controls.idealWip;
  const target = min !== undefined && max !== undefined ? `${min} to ${max}` : min !== undefined ? `at least ${min}` : max !== undefined ? `at most ${max}` : null;

  const tile = (title: string, link: string, children: ReactNode, wide = false) =>
    hidden.includes(title) ? null : (
      <article className={wide ? 'tile wide' : 'tile'}>
        <header>
          <h2>{title}</h2>
          <span className="row">
            <a href={`#/${link}`}>Open chart</a>
            <button type="button" className="link" aria-label={`Hide ${title}`} onClick={() => hide([...hidden, title])}>Hide</button>
          </span>
        </header>
        {children}
      </article>
    );

  return (
    <ViewFrame
      title={META.dashboard.title}
      subtitle={META.dashboard.subtitle}
      empty={items.length ? null : 'No items match this selection.'}
      help={<p>A summary of the period chosen above. Start with "Needs attention", then open a chart to understand why.</p>}
    >
      {hidden.length > 0 && (
        <p className="row">
          {BLOCKS.filter((b) => hidden.includes(b)).map((b) => (
            <button key={b} type="button" className="chip" onClick={() => hide(hidden.filter((h) => h !== b))}>Show {b}</button>
          ))}
        </p>
      )}
      <div className="tiles">
        {tile(
          'Cycle time',
          'cycle-time-scatterplot',
          finished.length ? (
            <>
              <Figures values={PERCENTILES.map((p) => ({ value: `${percentileAtMost(finished, p)} d`, label: `${p}% finish within` }))} />
              <p className="hint">From {finished.length} finished items.</p>
            </>
          ) : (
            <p className="hint">No item finished in this period.</p>
          ),
        )}
        {tile(
          'Next 30 days',
          'how-many',
          'error' in forecast ? (
            <p className="hint">{forecast.error}</p>
          ) : (
            <>
              <Figures values={PERCENTILES.map((p) => ({ value: `${forecast.at(p)}+`, label: `${p}% confidence` }))} />
              <p className="hint">Items likely to be finished, from the pace of the period above.</p>
            </>
          ),
        )}
        {tile(
          'Work in progress today',
          'wip',
          <>
            <Figures values={[{ value: open.length, label: 'items in progress' }]} />
            <p className={target && ((max !== undefined && open.length > max) || (min !== undefined && open.length < min)) ? 'warning' : 'hint'}>
              {!target
                ? 'Set a target with "Target WIP" above.'
                : max !== undefined && open.length > max
                  ? `▲ Above the target of ${target}.`
                  : min !== undefined && open.length < min
                    ? `▼ Below the target of ${target}.`
                    : `✓ Within the target of ${target}.`}
            </p>
          </>,
        )}
        {tile(
          'Started and finished',
          'cfd',
          <>
            <p className="hint">Running totals since the start of the period.</p>
            <Chart
            name="pace"
            height={240}
            option={(theme) => ({
              grid: { left: 48, right: 16, top: 40, bottom: 28 },
              legend: {},
              xAxis: { type: 'category', data: months.map((m) => monthName(m.month)) },
              yAxis: { type: 'value', minInterval: 1 },
              tooltip: { trigger: 'axis' },
              series: [
                { type: 'bar', name: 'Started', data: months.map((m) => m.started), barMaxWidth: 28, color: theme.series[1], itemStyle: { borderRadius: [4, 4, 0, 0] } },
                { type: 'bar', name: 'Finished', data: months.map((m) => m.finished), barMaxWidth: 28, color: theme.series[0], itemStyle: { borderRadius: [4, 4, 0, 0] } },
              ],
            })}
          />
          </>,
        )}
        {tile(
          'Work item age',
          'work-item-age',
          <Chart
            name="work-item-age-summary"
            height={420}
            onItemClick={(p) => {
              const day = ages.find((a) => a.day === p.value?.[0]);
              if (day) openItems(`In progress on ${dayTitle(day.day)}`, day.items);
            }}
            option={(theme) => {
              // Three measures with different scales: three small charts, one above the other.
              const rows = [
                { name: 'Total age (days)', colour: theme.series[6], data: ages.map((a) => [a.day, a.totalAge]) },
                { name: 'Average age (days)', colour: theme.series[0], data: ages.map((a) => [a.day, a.items.length ? Math.round((a.totalAge / a.items.length) * 10) / 10 : 0]) },
                { name: 'Items in progress', colour: theme.series[2], data: ages.map((a) => [a.day, a.items.length]) },
              ];
              return {
                title: rows.map((row, i) => ({ text: row.name, top: 8 + i * 136, left: 8, textStyle: { fontSize: 12, fontWeight: 'normal', color: theme.muted } })),
                grid: rows.map((_, i) => ({ left: 48, right: 16, top: 34 + i * 136, height: 80 })),
                xAxis: rows.map((_, i) => ({ ...dayAxis({ from: range.from, to: Math.min(range.to, today) }), gridIndex: i })),
                yAxis: rows.map((_, i) => ({ type: 'value', gridIndex: i, splitNumber: 2, minInterval: 1 })),
                tooltip: { trigger: 'item', formatter: (p: any) => `${shortDay(p.value[0])}<br>${p.seriesName}: ${p.value[1]}` },
                series: rows.map((row, i) => ({
                  type: 'line',
                  name: row.name,
                  xAxisIndex: i,
                  yAxisIndex: i,
                  color: row.colour,
                  symbol: 'circle',
                  symbolSize: 4,
                  lineStyle: { width: 2 },
                  data: row.data,
                })),
              };
            }}
          />,
          true,
        )}
        {tile(
          'Needs attention',
          'aging-wip',
          worrying.length ? (
            <div className="table-scroll tall">
              <table>
                <thead>
                  <tr>
                    <th>Key</th><th>Summary</th><th>Assignee</th><th className="number">Age (days)</th><th>Why</th>
                  </tr>
                </thead>
                <tbody>
                  {worrying.map(({ item, age, reasons }) => (
                    <tr key={item.raw.key}>
                      <td>{safeUrl(item.raw.url) ? <a href={item.raw.url} target="_blank" rel="noreferrer">{item.raw.key}</a> : item.raw.key}</td>
                      <td>{item.raw.summary}</td>
                      <td>{item.raw.assignee}</td>
                      <td className="number">{age}</td>
                      <td>{reasons.join('. ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="hint">Nothing in progress is old, stalled or blocked.</p>
          ),
          true,
        )}
      </div>
    </ViewFrame>
  );
}
