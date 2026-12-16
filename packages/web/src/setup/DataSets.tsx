import { Icon } from '../components/Icon.tsx';
import { dayToIso, type DataSet, type History, type Source } from '@agile/core';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { api, type Named } from '../api.ts';
import { useApp } from '../state.tsx';

type Kind = 'board' | 'project' | 'filter' | 'jql';

function Lookup({ kind, value, onChange }: { kind: 'boards' | 'projects' | 'filters'; value: string; onChange: (id: string, name: string) => void }) {
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<Named[]>([]);
  const [error, setError] = useState('');
  const list = useRef<HTMLSelectElement>(null);
  // With nothing chosen, React highlights the first option. It looks chosen, is not, and clicking it
  // changes nothing. So the list is made to show exactly what was chosen.
  useLayoutEffect(() => {
    list.current!.selectedIndex = options.findIndex((o) => String(o.id) === value);
  });
  useEffect(() => {
    const timer = setTimeout(() => api.lookup(kind, search).then((list) => (setOptions(list), setError('')), (e: Error) => setError(e.message)), 300);
    return () => clearTimeout(timer);
  }, [kind, search]);
  return (
    <>
      <input type="search" placeholder={`Search ${kind}`} aria-label={`Search ${kind}`} value={search} onChange={(e) => setSearch(e.target.value)} />
      <select
        ref={list}
        size={8}
        required
        aria-label={kind}
        value={value}
        onChange={(e) => onChange(e.target.value, options.find((o) => String(o.id) === e.target.value)?.name ?? '')}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>
      {error && <p className="error">{error}</p>}
    </>
  );
}

export function HistoryField({ value, onChange }: { value: History; onChange: (history: History) => void }) {
  const { today } = useApp();
  return (
    <fieldset>
      <legend>History to read</legend>
      <label className="row">
        <input type="radio" checked={value.kind === 'months'} onChange={() => onChange({ kind: 'months', months: 12 })} />
        Last
        <input
          type="number"
          min="1"
          max="600"
          aria-label="Number of months"
          disabled={value.kind !== 'months'}
          value={value.kind === 'months' ? value.months || '' : 12}
          onChange={(e) => onChange({ kind: 'months', months: Math.floor(Number(e.target.value)) })}
        />
        months
      </label>
      <label className="row">
        <input type="radio" checked={value.kind === 'since'} onChange={() => onChange({ kind: 'since', date: dayToIso(today - 365) })} />
        Since
        <input type="date" aria-label="Start date" disabled={value.kind !== 'since'} value={value.kind === 'since' ? value.date : ''} onChange={(e) => onChange({ kind: 'since', date: e.target.value })} />
      </label>
      <label className="row">
        <input type="radio" checked={value.kind === 'all'} onChange={() => onChange({ kind: 'all' })} />
        Everything
      </label>
      <p className="hint">Unfinished items are always included.</p>
    </fieldset>
  );
}

export function NewDataSet({ onCreated }: { onCreated: (dataSet: DataSet) => void }) {
  const [kind, setKind] = useState<Kind>('board');
  const [name, setName] = useState('');
  const [picked, setPicked] = useState('');
  const [jql, setJql] = useState('');
  const [useSubFilter, setSubFilter] = useState(true);
  const [history, setHistory] = useState<History>({ kind: 'months', months: 12 });
  const [error, setError] = useState('');

  const source = (): Source =>
    kind === 'board' ? { kind, boardId: Number(picked), useSubFilter }
    : kind === 'project' ? { kind, projectKey: picked }
    : kind === 'filter' ? { kind, filterId: picked }
    : { kind, jql };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    try {
      onCreated(await api.createDataSet({ name, source: source(), history }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <form className="form" onSubmit={create}>
      <label>
        Read items from
        <select value={kind} onChange={(e) => (setKind(e.target.value as Kind), setPicked(''))}>
          <option value="board">A board</option>
          <option value="project">A project</option>
          <option value="filter">A saved filter</option>
          <option value="jql">A JQL query</option>
        </select>
      </label>
      {kind === 'jql' ? (
        <label>
          JQL
          <textarea required rows={3} value={jql} onChange={(e) => setJql(e.target.value)} placeholder='project = ABC AND component = "api"' />
        </label>
      ) : (
        <Lookup key={kind} kind={`${kind}s`} value={picked} onChange={(id, label) => (setPicked(id), setName((n) => n || label))} />
      )}
      {kind === 'board' && (
        <label className="row">
          <input type="checkbox" checked={useSubFilter} onChange={(e) => setSubFilter(e.target.checked)} />
          Apply the board's sub-filter
        </label>
      )}
      <label>
        Name
        <input required value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <HistoryField value={history} onChange={setHistory} />
      {error && <p className="error">{error}</p>}
      <button type="submit" className="button primary"><Icon name="sync" />Create and sync</button>
    </form>
  );
}

function Editor({ dataSet }: { dataSet: DataSet }) {
  const { data, reload, syncNow, connection, link } = useApp();
  const [name, setName] = useState(dataSet.name);
  const [history, setHistory] = useState(dataSet.history);
  const [custom, setCustom] = useState(dataSet.customFields);
  const [fields, setFields] = useState<Named[]>([]);
  const [message, setMessage] = useState('');
  const demo = dataSet.source.kind === 'demo';

  useEffect(() => {
    if (!demo && connection.configured) api.lookup('fields').then(setFields, (e: Error) => setMessage(e.message));
  }, [demo, connection.configured]);

  const types = [...new Map((data?.items ?? []).map((i) => [i.type, i.typeLevel])).entries()].sort();
  const excluded = dataSet.excludedTypes ?? types.filter(([, level]) => level !== 0).map(([type]) => type);

  const update = async (changes: Partial<DataSet>, resync = false) => {
    try {
      await api.updateDataSet(dataSet.id, changes);
      await reload(dataSet.id);
      if (resync) await syncNow(dataSet.id);
      setMessage('Saved.');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <div className="card">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void update({ name, history, customFields: custom }, !demo);
        }}
      >
        <label>
          Name
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {!demo && <HistoryField value={history} onChange={setHistory} />}
        {fields.length > 0 && (
          <fieldset>
            <legend>Custom fields to filter by</legend>
            <div className="checklist tall">
              {fields.map((f) => (
                <label key={f.id}>
                  <input
                    type="checkbox"
                    checked={custom.some((c) => c.id === f.id)}
                    onChange={(e) => setCustom(e.target.checked ? [...custom, { id: String(f.id), name: f.name }] : custom.filter((c) => c.id !== f.id))}
                  />
                  {f.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button type="submit" className="button primary"><Icon name="check" />{demo ? 'Save' : 'Save and sync'}</button>
      </form>
      <fieldset>
        <legend>Item types included in the metrics</legend>
        {types.map(([type]) => (
          <label key={type} className="row">
            <input
              type="checkbox"
              checked={!excluded.includes(type)}
              onChange={(e) => void update({ excludedTypes: e.target.checked ? excluded.filter((t) => t !== type) : [...excluded, type] })}
            />
            {type}
          </label>
        ))}
      </fieldset>
      <div className="row">
        <a className="button" href={link('settings/stages')}><Icon name="stages" />Edit workflow stages</a>
        <button
          type="button"
          className="button danger"
          onClick={async () => {
            if (!confirm(`Delete "${dataSet.name}" and its synced items from this computer?`)) return;
            await api.deleteDataSet(dataSet.id);
            localStorage.removeItem('dataSet');
            await reload();
          }}
        >
          <Icon name="trash" />Delete data set
        </button>
      </div>
      {message && <p role="status" className="hint">{message}</p>}
    </div>
  );
}

export function DataSets() {
  const { dataSet, connection } = useApp();
  return (
    <section className="view narrow">
      <header>
        <h1>Data sets</h1>
        <p className="subtitle">What is read from Jira. Choose the data set to edit at the top of the page.</p>
      </header>
      {dataSet && <Editor key={dataSet.id} dataSet={dataSet} />}
      <h2>Add a data set</h2>
      {connection.configured ? (
        <a className="button" href="#/setup"><Icon name="plus" />New data set from Jira</a>
      ) : (
        <p className="hint">
          <a href="#/settings/connection">Connect to Jira</a> first.
        </p>
      )}
    </section>
  );
}
