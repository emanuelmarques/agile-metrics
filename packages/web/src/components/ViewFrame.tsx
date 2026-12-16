import type { Filter, Stage } from '@agile/core';
import type { ReactNode } from 'react';
import { useApp } from '../state.tsx';
import { FilterPicker, StagePicker } from './Filters.tsx';

export interface LocalControls {
  filter: Filter;
  setFilter: (filter: Filter) => void;
  hiddenStages: string[];
  setHiddenStages: (hidden: string[]) => void;
}

interface Props {
  title: string;
  subtitle: string;
  help: ReactNode;
  local?: LocalControls;
  /** Options that belong to this chart only. */
  options?: ReactNode;
  insights?: string[];
  /** When set, shown instead of the chart. */
  empty?: string | null;
  children: ReactNode;
}

export function ViewFrame({ title, subtitle, help, local, options, insights, empty, children }: Props) {
  const { dataSet, controls } = useApp();
  return (
    <section className="view">
      <header>
        <h1>{title}</h1>
        <p className="subtitle">{subtitle}</p>
      </header>
      <details className="help">
        <summary>How to read this</summary>
        {help}
      </details>
      {(local || options) && (
        <div className="controls local" aria-label="Controls for this chart">
          {local && (
            <>
              <FilterPicker label="Chart filters" value={local.filter} onChange={local.setFilter} />
              <StagePicker
                label="Chart stages"
                stages={(dataSet?.mapping?.stages ?? []).filter((s: Stage) => !controls.hiddenStages.includes(s.id))}
                hidden={local.hiddenStages}
                onChange={local.setHiddenStages}
              />
            </>
          )}
          {options}
        </div>
      )}
      {insights && insights.length > 0 && !empty && (
        <ul className="insights" aria-label="Insights">
          {insights.map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      )}
      {empty ? <p className="empty">{empty}</p> : children}
    </section>
  );
}
