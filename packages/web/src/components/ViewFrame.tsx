import type { Filter, Stage } from '@agile/core';
import { useContext, type ReactNode } from 'react';
import { useApp, ViewName } from '../state.tsx';
import { ControlsBar } from './ControlsBar.tsx';
import { FilterPicker, StagePicker } from './Filters.tsx';
import { Icon } from './Icon.tsx';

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
  /** A sentence under the title with what matters most right now. */
  finding?: ReactNode;
  /** The finding is good news. */
  calm?: boolean;
  /** When set, shown instead of the chart. */
  empty?: string | null;
  children: ReactNode;
}

const filtering = (filter: Filter) => Object.values(filter).some((values) => values.length);

export function ViewFrame({ title, subtitle, help, local, options, insights, finding, calm, empty, children }: Props) {
  const { dataSet, controls, setControls } = useApp();
  const view = useContext(ViewName);
  const filtered = filtering(controls.filter) || (local !== undefined && filtering(local.filter));
  const clear = () => {
    setControls({ filter: {} });
    local?.setFilter({});
  };
  return (
    <section className="view">
      <header className="title">
        <div>
          <h1>{title}</h1>
          <p className="subtitle">{subtitle}</p>
        </div>
        <details className="help">
          <summary>
            <Icon name="info" />
            How to read this
          </summary>
          {help}
        </details>
      </header>
      {finding && !empty && <p className={calm ? 'finding calm' : 'finding'} data-testid="finding">{finding}</p>}
      {view !== 'data' && <ControlsBar />}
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
      {empty ? (
        <div className="empty-state">
          <Icon name="search" size={28} />
          <p className="empty">{empty}</p>
          {filtered && (
            <button type="button" className="button" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      ) : (
        children
      )}
    </section>
  );
}
