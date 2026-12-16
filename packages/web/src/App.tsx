import { toDay } from '@agile/core';
import { useSyncExternalStore } from 'react';
import { ControlsBar } from './components/ControlsBar.tsx';
import { ItemsDialog } from './components/ItemsDialog.tsx';
import { longDay } from './format.ts';
import { Connection } from './setup/Connection.tsx';
import { DataSets } from './setup/DataSets.tsx';
import { MappingEditor } from './setup/Mapping.tsx';
import { Setup } from './setup/Setup.tsx';
import { AppProvider, useApp, ViewName } from './state.tsx';
import { VIEWS } from './views/registry.ts';

const useHash = () =>
  useSyncExternalStore(
    (notify) => {
      addEventListener('hashchange', notify);
      return () => removeEventListener('hashchange', notify);
    },
    () => location.hash,
  );

function Sidebar({ page }: { page: string }) {
  const link = (id: string) => ({ href: `#/${id}`, 'aria-current': page === id ? ('page' as const) : undefined });
  return (
    <nav aria-label="Charts">
      <div className="brand">agile-metrics</div>
      <ul>
        {VIEWS.map((view) => (
          <li key={view.id}>
            <a {...link(view.id)}>
              <strong>{view.title}</strong>
              <span>{view.subtitle}</span>
            </a>
          </li>
        ))}
      </ul>
      <ul className="settings">
        <li><a {...link('settings/datasets')}><strong>Data sets</strong></a></li>
        <li><a {...link('settings/connection')}><strong>Jira connection</strong></a></li>
      </ul>
    </nav>
  );
}

function TopBar() {
  const { dataSets, dataSet, select, sync, syncNow, connection, today } = useApp();
  if (!dataSet) return null;
  const demo = dataSet.source.kind === 'demo';
  const daysLeft = connection.expiresOn ? toDay(connection.expiresOn) - today : null;
  const synced = dataSet.lastSync
    ? `Synced ${longDay(toDay(dataSet.lastSync))}, ${new Date(dataSet.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    : 'Never synced';
  return (
    <div className="topbar">
      <label>
        Data set
        <select value={dataSet.id} onChange={(e) => select(e.target.value)}>
          {dataSets.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </label>
      <span className="spacer" />
      {daysLeft !== null && daysLeft <= 14 && !demo && (
        <a className="warning" href="#/settings/connection">
          {daysLeft < 0 ? 'Jira token expired' : `Jira token expires in ${daysLeft} days`}
        </a>
      )}
      {sync?.error && <span className="error" role="alert">{sync.error} <a href="#/settings/connection">Check the connection</a></span>}
      <span className="hint" role="status">
        {sync?.running ? `${sync.phase}${sync.done ? ` ${sync.done}${sync.total ? ` of ${sync.total}` : ''}` : ''}…` : demo ? 'Sample data' : synced}
      </span>
      {!demo && (
        <button type="button" className="button" disabled={sync?.running} onClick={() => syncNow()}>Sync</button>
      )}
      {sync?.running && <progress max={sync.total || undefined} value={sync.total ? sync.done : undefined} />}
    </div>
  );
}

function Page({ page }: { page: string }) {
  const { dataSet, data } = useApp();
  if (page === 'settings/connection') return <Connection />;
  if (page === 'settings/datasets') return <DataSets />;
  if (page === 'setup' || !dataSet) return <Setup />;
  if (page === 'settings/stages') {
    return <MappingEditor key={dataSet.id} dataSet={dataSet} onSaved={() => (location.hash = '#/dashboard')} />;
  }
  if (!data) return <p className="empty">Loading…</p>;
  if (!dataSet.mapping) {
    if (!dataSet.lastSync) return <p className="empty">This data set has not been synced yet. Use the Sync button above.</p>;
    return <MappingEditor key={dataSet.id} dataSet={dataSet} onSaved={() => {}} />;
  }
  const view = VIEWS.find((v) => v.id === page) ?? VIEWS[0];
  const Current = view.component;
  return (
    <>
      {view.id !== 'data' && <ControlsBar />}
      <ViewName value={view.id}>
        <Current key={`${view.id}:${dataSet.id}`} />
      </ViewName>
    </>
  );
}

function Layout() {
  const { ready, error } = useApp();
  const page = useHash().replace(/^#\/?/, '') || 'dashboard';
  if (!ready) return <p className="empty">Loading…</p>;
  return (
    <div className="layout">
      <Sidebar page={page} />
      <main>
        {error && <p className="error banner" role="alert">{error}</p>}
        <TopBar />
        <Page page={page} />
      </main>
      <ItemsDialog />
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <Layout />
    </AppProvider>
  );
}
