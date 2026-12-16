import { useEffect, useState } from 'react';
import { api, type SavedView } from '../api.ts';
import { defaultControls, useApp, type Controls } from '../state.tsx';
import { Popover } from './Popover.tsx';

interface State {
  controls: Controls;
  page: string;
}

export function SavedViews() {
  const { dataSet, controls, setControls } = useApp();
  const [views, setViews] = useState<SavedView[]>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const id = dataSet?.id;

  useEffect(() => {
    if (id) api.views(id).then(setViews, (e: Error) => setError(e.message));
  }, [id]);

  if (!id) return null;
  const run = (work: Promise<unknown>) =>
    work.then(() => api.views(id)).then(setViews).then(() => setError(''), (e: Error) => setError(e.message));

  return (
    <Popover label="Saved views">
      {views.map((view) => (
        <div key={view.id} className="row">
          <button
            type="button"
            className="link"
            onClick={() => {
              const state = view.state as State;
              setControls({ ...defaultControls, ...state.controls });
              location.hash = state.page;
            }}
          >
            {view.name}
          </button>
          <button type="button" className="link danger" aria-label={`Delete ${view.name}`} onClick={() => run(api.deleteView(id, view.id))}>
            Delete
          </button>
        </div>
      ))}
      {!views.length && <p className="hint">Save the current chart, period and filters to come back to them.</p>}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const view = { id: crypto.randomUUID(), name: name.trim(), state: { controls, page: location.hash } satisfies State };
          if (view.name) void run(api.saveView(id, view)).then(() => setName(''));
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="View name" aria-label="View name" />
        <button type="submit" className="button" disabled={!name.trim()}>Save</button>
      </form>
      {error && <p className="error">{error}</p>}
    </Popover>
  );
}
