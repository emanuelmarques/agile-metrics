import { dayParts, when, type Day } from '@agile/core';
import { useMemo } from 'react';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { monthName, shortDay } from '../format.ts';
import { useApp, useViewData, useOption } from '../state.tsx';
import { NumberField } from './common.tsx';
import { distribution } from './distribution.ts';
import { META } from './meta.ts';
import { CONFIDENCE, Confidence, DateField, dateText, historyNote, useForecastInputs } from './monteCarlo.tsx';

/** The months from the start date to the latest forecast date, with the four dates marked. */
function Calendar({ start, marks }: { start: Day; marks: Map<Day, string> }) {
  const last = Math.max(...marks.keys());
  const months: Day[][] = [];
  for (let day = start - dayParts(start).date + 1; day <= last && months.length < 12; ) {
    const month = dayParts(day).month;
    const days: Day[] = [];
    while (dayParts(day).month === month) days.push(day++);
    months.push(days);
  }
  return (
    <div className="card calendar">
      {months.map((days) => (
        <table key={days[0]}>
          <caption>{monthName(days[0])}</caption>
          <thead>
            <tr>
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                <th key={d} scope="col">{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks(days).map((week, i) => (
              <tr key={i}>
                {week.map((day, j) => (
                  <td key={j} className={day === null ? '' : marks.has(day) ? 'marked' : day === start ? 'start' : ''}>
                    {day !== null && dayParts(day).date}
                    {day !== null && marks.has(day) && <small>{marks.get(day)}</small>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function weeks(days: Day[]): (Day | null)[][] {
  // Weekdays run from Sunday = 0; the calendar starts on Monday.
  const cells: (Day | null)[] = [...Array<null>((dayParts(days[0]).weekday + 6) % 7).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function When() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { today } = useApp();
  const [start, setStart] = useOption('start', today);
  const [low, setLow] = useOption<number | ''>('low', 20);
  const [high, setHigh] = useOption<number | ''>('high', '');
  const { samples, scale, trials, controls } = useForecastInputs(items, range);
  const meta = META.when;

  const wanted: number | [number, number] = high === '' ? Number(low) : [Number(low), high];
  const key = `${samples.join()}|${start}|${wanted}|${trials}|${scale}`;
  const forecast = useMemo(() => when({ samples, startDay: start, items: wanted, trials, scale }), [key]);
  const results = 'error' in forecast ? null : forecast;

  const first = results?.outcomes[0].value ?? start;
  const last = results?.outcomes[results.outcomes.length - 1].value ?? start;
  const byDay = new Map(results?.outcomes.map((o) => [o.value, o.count]));
  const span = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const marks = new Map<Day, string>();
  if (results) for (const p of CONFIDENCE) marks.set(results.at(p), [marks.get(results.at(p)), `${p}%`].filter(Boolean).join(' '));

  return (
    <ViewFrame
      title={meta.title}
      subtitle={meta.subtitle}
      local={local}
      empty={!items.length ? 'No items match this selection.' : 'error' in forecast ? forecast.error : null}
      insights={results ? [`There is an 85% chance of being done by ${dateText(results.at(85))}.`, historyNote(samples, trials)] : []}
      help={
        <p>
          The computer replays your past days thousands of times until the items you ask for are finished. "85% confidence" is the date by which 85%
          of those futures were done. Plan with 85% or 95%, not 50%: half of the time you would be late.
        </p>
      }
      options={
        <>
          <DateField label="Start" value={start} onChange={setStart} />
          <NumberField label="Items" min={1} value={low} onChange={setLow} />
          <NumberField label="up to (optional)" min={1} value={high} onChange={setHigh} />
          {controls}
        </>
      }
    >
      {results && (
        <>
          <Confidence values={CONFIDENCE.map((p) => ({ p, text: dateText(results.at(p)) }))} />
          <Calendar start={start} marks={marks} />
          <Chart
            name="monte-carlo-when"
            option={(theme) =>
              distribution(
                {
                  labels: span.map(shortDay),
                  counts: span.map((d) => byDay.get(d) ?? 0),
                  lines: CONFIDENCE.map((p) => ({ index: results.at(p) - first, label: `${p}%` })),
                  xName: 'Finish date',
                  yName: 'Trials',
                },
                theme,
              )
            }
          />
        </>
      )}
    </ViewFrame>
  );
}
