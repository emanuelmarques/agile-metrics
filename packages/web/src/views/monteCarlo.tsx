import { dayToIso, throughputSamples, toDay, type Day, type Item } from '@agile/core';
import { longDay } from '../format.ts';
import { useApp, useOption } from '../state.tsx';
import { NumberField, SelectField, type Range } from './common.tsx';

type HistoryChoice = 'above' | '30' | '90' | '180' | 'all' | 'custom';

export function DateField({ label, value, onChange }: { label: string; value: Day; onChange: (day: Day) => void }) {
  return (
    <label>
      {label}
      <input type="date" value={dayToIso(value)} onChange={(e) => e.target.value && onChange(toDay(e.target.value))} />
    </label>
  );
}

/** The inputs both forecasts share: which history to sample, how much to scale it, and how many trials. */
export function useForecastInputs(items: Item[], above: Range) {
  const { today, historyFrom } = useApp();
  const [choice, setChoice] = useOption<HistoryChoice>('choice', 'above');
  const [custom, setCustom] = useOption<Range>('custom', { from: today - 90, to: today - 1 });
  const [scale, setScale] = useOption<number | ''>('scale', 1);
  const [trials, setTrials] = useOption('trials', 10_000);

  const history: Range =
    choice === 'above' ? above
    : choice === 'custom' ? custom
    : choice === 'all' ? { from: -Infinity, to: today }
    : { from: today - Number(choice), to: today - 1 };
  const samples = throughputSamples(items, history.from, history.to, today, historyFrom);

  const controls = (
    <>
      <SelectField
        label="Learn from"
        value={choice}
        onChange={setChoice}
        options={[['above', 'The period above'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['180', 'Last 180 days'], ['all', 'All history'], ['custom', 'Custom dates']]}
      />
      {choice === 'custom' && (
        <>
          <DateField label="From" value={custom.from} onChange={(from) => setCustom({ ...custom, from })} />
          <DateField label="To" value={custom.to} onChange={(to) => setCustom({ ...custom, to })} />
        </>
      )}
      <NumberField label="Throughput scale" min={0.1} step={0.1} value={scale} onChange={setScale} />
      <button type="button" className="button" disabled={trials >= 160_000} onClick={() => setTrials(trials * 2)}>
        Run more trials
      </button>
    </>
  );

  return { samples, scale: Number(scale), trials, controls };
}

export const historyNote = (samples: number[], trials: number) =>
  `${trials.toLocaleString('en-GB')} trials, drawing from ${samples.length} days in which ${samples.reduce((a, b) => a + b, 0)} items were finished.`;

export function Confidence({ values }: { values: { p: number; text: string }[] }) {
  return (
    <div className="card figures">
      {values.map(({ p, text }) => (
        <div key={p} className="figure">
          <strong>{text}</strong>
          <span>{p}% confidence</span>
        </div>
      ))}
    </div>
  );
}

export const CONFIDENCE = [50, 70, 85, 95];
export const dateText = longDay;
