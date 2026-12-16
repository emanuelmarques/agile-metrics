import { dayToIso, resolvePeriod, toDay, type Period } from '@agile/core';
import { useApp } from '../state.tsx';
import { FilterPicker, StagePicker } from './Filters.tsx';
import { Popover } from './Popover.tsx';
import { SavedViews } from './SavedViews.tsx';

const PERIODS: [Period['kind'], string][] = [
  ['last30', 'Last 30 days'], ['last90', 'Last 90 days'], ['thisMonth', 'This month'], ['previousMonth', 'Previous month'],
  ['thisYear', 'This year'], ['all', 'All time'], ['fixed', 'Custom dates'],
];

/** Controls that apply to every chart. */
export function ControlsBar() {
  const { controls, setControls, dataSet, today } = useApp();
  const { period, idealWip } = controls;

  const choose = (kind: Period['kind']) => {
    if (kind !== 'fixed') return setControls({ period: { kind } });
    const current = resolvePeriod(period, today, []);
    setControls({ period: { kind: 'fixed', from: current.from, to: current.to } });
  };
  const bound = (value: string) => (value === '' || Number(value) < 0 ? undefined : Number(value));

  return (
    <div className="controls" aria-label="Controls for all charts">
      <label>
        Period
        <select value={period.kind} onChange={(e) => choose(e.target.value as Period['kind'])}>
          {PERIODS.map(([kind, label]) => (
            <option key={kind} value={kind}>{label}</option>
          ))}
        </select>
      </label>
      {period.kind === 'fixed' && (
        <>
          <input type="date" aria-label="From" value={dayToIso(period.from)} onChange={(e) => e.target.value && setControls({ period: { ...period, from: toDay(e.target.value) } })} />
          <input type="date" aria-label="To" value={dayToIso(period.to)} onChange={(e) => e.target.value && setControls({ period: { ...period, to: toDay(e.target.value) } })} />
        </>
      )}
      <FilterPicker label="Filters" value={controls.filter} onChange={(filter) => setControls({ filter })} />
      <StagePicker
        label="Stages"
        stages={dataSet?.mapping?.stages ?? []}
        hidden={controls.hiddenStages}
        onChange={(hiddenStages) => setControls({ hiddenStages })}
      />
      <Popover label="Target WIP" icon="target" active={idealWip.min !== undefined || idealWip.max !== undefined}>
        <label className="row">
          Minimum
          <input type="number" min="0" value={idealWip.min ?? ''} onChange={(e) => setControls({ idealWip: { ...idealWip, min: bound(e.target.value) } })} />
        </label>
        <label className="row">
          Maximum
          <input type="number" min="0" value={idealWip.max ?? ''} onChange={(e) => setControls({ idealWip: { ...idealWip, max: bound(e.target.value) } })} />
        </label>
      </Popover>
      <span className="spacer" />
      <SavedViews />
    </div>
  );
}
