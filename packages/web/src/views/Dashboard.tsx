import { attention, cycleTimes, howMany, pace, percentileAtMost, stageLoad, throughputSamples, wipByDay } from '@agile/core';
import { useMemo, useState, type ReactNode } from 'react';
import { Chart } from '../components/Chart.tsx';
import { Icon, type IconName } from '../components/Icon.tsx';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { monthName, safeUrl, shortDay } from '../format.ts';
import { useApp, useViewData } from '../state.tsx';
import { dayAxis, dayTitle } from './common.tsx';
import { META } from './meta.ts';

const PERCENTILES = [50, 70, 85, 95];
const STALLED_AFTER = 7;
const BLOCKS = ['Cycle time', 'Next 30 days', 'Work in progress today', 'Started and finished', 'Work item age', 'Needs attention'];

function Figures({ values, lead }: { values: { value: string | number; label: string }[]; lead?: number }) {
  return (
    <div className="figures">
      {values.map((f, i) => (
        <div key={f.label} className={i === lead ? 'figure lead' : 'figure'}>
          <strong>{f.value}</strong>
          <span>{f.label}</span>
        </div>
      ))}
    </div>
  );
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Dashboard() {
  const { items, range, mapping } = useViewData();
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

  const outside = max !== undefined && open.length > max ? 'Above' : min !== undefined && open.length < min ? 'Below' : null;
  const load = stageLoad(items, mapping.stages, today);
  const busiest = Math.max(1, ...load.map((s) => s.items.length));
  const older = worrying.filter((w) => p85 !== null && w.age > p85).length;
  const stalled = worrying.filter((w) => today - w.item.lastMoved > STALLED_AFTER).length;
  const blocked = worrying.filter((w) => w.item.blockedNow).length;
  const oldest = [...worrying].sort((a, b) => b.age - a.age)[0];
  const finding = !worrying.length ? (
    <>
      <Icon name="check" size={18} />
      <span>Nothing in progress is old, stalled or blocked.</span>
    </>
  ) : (
    <>
      <Icon name="alert" size={18} />
      <span>
        <strong>{count(worrying.length, 'item needs', 'items need')} attention:</strong>{' '}
        {[older && `${older} older than 85% of finished work`, stalled && `${stalled} stalled for over ${STALLED_AFTER} days`, blocked && `${blocked} blocked`]
          .filter(Boolean)
          .join(', ')}
        . The oldest, {oldest.item.raw.key}, has been in progress for {count(oldest.age, 'day')}.
      </span>
    </>
  );

  const tile = (title: string, icon: IconName, link: string, children: ReactNode, size = 'half') =>
    hidden.includes(title) ? null : (
      <article className={`tile ${size}`}>
        <header>
          <h2>
            <Icon name={icon} />
            {title}
          </h2>
          <span className="row">
            <a className="button quiet" href={`#/${link}`}>
              Open chart
              <Icon name="open" />
            </a>
            <button type="button" className="button quiet icon-only" aria-label={`Hide ${title}`} title="Hide this block" onClick={() => hide([...hidden, title])}>
              <Icon name="hide" />
            </button>
          </span>
        </header>
        {children}
      </article>
    );

  return (
    <ViewFrame
      title={META.dashboard.title}
      subtitle={META.dashboard.subtitle}
      finding={finding}
      calm={!worrying.length}
      empty={items.length ? null : 'No items match this selection.'}
      help={<p>A summary of the period chosen above. Start with "Needs attention", then open a chart to understand why.</p>}
    >
      {hidden.length > 0 && (
        <p className="row">
          {BLOCKS.filter((b) => hidden.includes(b)).map((b) => (
            <button key={b} type="button" className="chip" onClick={() => hide(hidden.filter((h) => h !== b))}>
              <Icon name="plus" size={14} />
              Show {b}
            </button>
          ))}
        </p>
      )}
      <div className="tiles">
        {tile(
          'Cycle time',
          'cycle-time-scatterplot',
          'cycle-time-scatterplot',
          finished.length ? (
            <>
              <Figures lead={2} values={PERCENTILES.map((p) => ({ value: `${percentileAtMost(finished, p)} d`, label: `${p}% finish within` }))} />
              <p className="hint">From {finished.length} finished items.</p>
            </>
          ) : (
            <p className="hint">No item finished in this period.</p>
          ),
        )}
        {tile(
          'Next 30 days',
          'how-many',
          'how-many',
          'error' in forecast ? (
            <p className="hint">{forecast.error}</p>
          ) : (
            <>
              <Figures lead={2} values={PERCENTILES.map((p) => ({ value: `${forecast.at(p)}+`, label: `${p}% confidence` }))} />
              <p className="hint">Items likely to be finished, from the pace of the period above.</p>
            </>
          ),
        )}
        {tile(
          'Work in progress today',
          'wip',
          'wip',
          <>
            <div className="wip-summary">
              <p className="figure lead">
                <strong data-testid="wip-total">{open.length}</strong>
                <span>items in progress</span>
              </p>
              <p className={outside ? 'warning' : 'hint'}>
                {target && <Icon name={outside ? 'alert' : 'check'} />}
                {!target ? 'Set a target with "Target WIP" above.' : outside ? `${outside} the target of ${target}.` : `Within the target of ${target}.`}
              </p>
            </div>
            <ul className="flow" aria-label="Work in progress by stage">
              {load.map((s) => (
                <li key={s.stage.id}>
                  <button type="button" disabled={!s.items.length} onClick={() => openItems(`In ${s.stage.name} today`, s.items)}>
                    <strong>{s.items.length}</strong>
                    <span>{s.stage.name}</span>
                    <small>{s.oldest === null ? 'empty' : `oldest ${count(s.oldest, 'day')}`}</small>
                    <i style={{ width: `${(s.items.length / busiest) * 100}%` }} />
                  </button>
                </li>
              ))}
            </ul>
          </>,
          'full',
        )}
        {tile(
          'Needs attention',
          'alert',
          'aging-wip',
          worrying.length ? (
            <div className="table-scroll tall">
              <table className="attention">
                <thead>
                  <tr>
                    <th>Key</th><th>Summary</th><th>Assignee</th><th className="number">Age (days)</th><th>Why</th>
                  </tr>
                </thead>
                <tbody>
                  {worrying.map(({ item, age, reasons }) => (
                    <tr key={item.raw.key}>
                      <td className="key">{safeUrl(item.raw.url) ? <a href={item.raw.url} target="_blank" rel="noreferrer">{item.raw.key}</a> : item.raw.key}</td>
                      <td>{item.raw.summary}</td>
                      <td>{item.raw.assignee}</td>
                      <td className="number">{age}</td>
                      <td>
                        <span className="pills">
                          {reasons.map((reason) => (
                            <span key={reason} className={reason === 'Blocked' ? 'pill negative' : 'pill'}>{reason}</span>
                          ))}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="hint">Nothing in progress is old, stalled or blocked.</p>
          ),
          'full',
        )}
        {tile(
          'Started and finished',
          'throughput',
          'cfd',
          <>
            <p className="hint">Running totals since the start of the period.</p>
            <Chart
              name="pace"
              height={420}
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
          'work-item-age',
          <Chart
            name="work-item-age-summary"
            height={447}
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
                title: rows.map((row, i) => ({ text: row.name, top: 8 + i * 144, left: 8, textStyle: { fontSize: 12, fontWeight: 'normal', color: theme.muted } })),
                grid: rows.map((_, i) => ({ left: 48, right: 16, top: 34 + i * 144, height: 88 })),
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
        )}
      </div>
    </ViewFrame>
  );
}
