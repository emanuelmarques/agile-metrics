import { useState } from 'react';
import { api } from '../api.ts';
import { Icon } from '../components/Icon.tsx';
import { useApp } from '../state.tsx';
import { Connection } from './Connection.tsx';
import { NewDataSet } from './DataSets.tsx';
import { MappingEditor } from './Mapping.tsx';

const STEPS = ['Connect to Jira', 'Choose what to read', 'Confirm the stages', 'See the dashboard'];
const STEP_ICONS = ['connection', 'datasets', 'stages', 'dashboard'] as const;

/** The guided path from nothing to a first dashboard. */
export function Setup() {
  const { connection, dataSets, reload, syncNow, sync, select } = useApp();
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const created = dataSets.find((d) => d.id === createdId);
  const step = created ? 2 : connection.configured ? 1 : 0;

  const demo = async () => {
    try {
      const dataSet = await api.demo();
      await reload(dataSet.id);
      location.hash = '#/dashboard';
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="view setup">
      <ol className="steps">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : ''}>
            <b>{i < step ? <Icon name="check" size={14} /> : <Icon name={STEP_ICONS[i]} size={14} />}</b>
            {label}
          </li>
        ))}
      </ol>
      {step < 2 && dataSets.length === 0 && (
        <div className="card">
          <h2>Just looking?</h2>
          <p className="hint">Explore every chart with a made-up team. No Jira needed.</p>
          <button type="button" className="button" onClick={demo}>Try with sample data</button>
          {error && <p className="error">{error}</p>}
        </div>
      )}
      {step === 0 && <Connection />}
      {step === 1 && (
        <div className="card">
          <h1>Choose what to read</h1>
          <NewDataSet
            onCreated={async (dataSet) => {
              // Stay on the guided path: without this, the new data set would take over the page.
              location.hash = '#/setup';
              await reload(dataSet.id);
              select(dataSet.id);
              setCreatedId(dataSet.id);
              await syncNow(dataSet.id);
            }}
          />
        </div>
      )}
      {step === 2 && created && (
        sync?.running ? (
          <p className="empty">Reading your history from Jira. This can take a few minutes the first time.</p>
        ) : sync?.error || !created.lastSync ? (
          <div className="card">
            <p className="error">{sync?.error ?? 'The data set has not been synced yet.'}</p>
            <button type="button" className="button primary" onClick={() => syncNow(created.id)}>Sync again</button>
          </div>
        ) : (
          <MappingEditor dataSet={created} onSaved={() => (location.hash = '#/dashboard')} />
        )
      )}
    </section>
  );
}
