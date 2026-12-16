import { howMany } from '@agile/core';
import { useMemo } from 'react';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { useApp, useViewData, useOption } from '../state.tsx';
import { distribution } from './distribution.ts';
import { META } from './meta.ts';
import { CONFIDENCE, Confidence, DateField, dateText, historyNote, useForecastInputs } from './monteCarlo.tsx';

export function HowMany() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { today } = useApp();
  const [start, setStart] = useOption('start', today + 1);
  const [end, setEnd] = useOption('end', today + 30);
  const { samples, scale, trials, controls } = useForecastInputs(items, range);
  const meta = META['how-many'];

  const days = end - start + 1;
  const key = `${samples.join()}|${days}|${trials}|${scale}`;
  const forecast = useMemo(() => howMany({ samples, days, trials, scale }), [key]);

  const results = 'error' in forecast ? null : forecast;
  const low = results?.outcomes[0].value ?? 0;
  const high = results?.outcomes[results.outcomes.length - 1].value ?? 0;
  const counts = Array.from({ length: high - low + 1 }, (_, i) => results?.outcomes.find((o) => o.value === low + i)?.count ?? 0);

  return (
    <ViewFrame
      title={meta.title}
      subtitle={meta.subtitle}
      local={local}
      empty={!items.length ? 'No items match this selection.' : 'error' in forecast ? forecast.error : null}
      insights={results ? [`There is an 85% chance of finishing at least ${results.at(85)} items by ${dateText(end)}.`, historyNote(samples, trials)] : []}
      help={
        <p>
          The computer replays your past days thousands of times, picking a random day's throughput for each future day. "85% confidence: 12" means
          that in 85% of those futures at least 12 items were finished.
        </p>
      }
      options={
        <>
          <DateField label="Start" value={start} onChange={setStart} />
          <DateField label="End" value={end} onChange={setEnd} />
          {controls}
        </>
      }
    >
      {results && (
        <>
          <Confidence values={CONFIDENCE.map((p) => ({ p, text: `${results.at(p)}+` }))} />
          <Chart
            name="monte-carlo-how-many"
            option={(theme) =>
              distribution(
                {
                  labels: counts.map((_, i) => String(low + i)),
                  counts,
                  lines: CONFIDENCE.map((p) => ({ index: results.at(p) - low, label: `${p}%` })),
                  xName: 'Items finished',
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
