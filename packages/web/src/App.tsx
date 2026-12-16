import { toDay } from '@agile/core';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Icon, Logo } from './components/Icon.tsx';
import { ItemsDialog } from './components/ItemsDialog.tsx';
import { longDay } from './format.ts';
import { Connection } from './setup/Connection.tsx';
import { DataSets } from './setup/DataSets.tsx';
import { MappingEditor } from './setup/Mapping.tsx';
import { Setup } from './setup/Setup.tsx';
import { AppProvider, useApp, ViewName } from './state.tsx';
import { setThemeChoice, useThemeChoice, type ThemeChoice } from './theme.ts';
import { META } from './views/meta.ts';
import { GROUPS, VIEWS } from './views/registry.ts';

const useHash = () =>
  useSyncExternalStore(
    (notify) => {
      addEventListener('hashchange', notify);
      return () => removeEventListener('hashchange', notify);
    },
    () => location.hash,
  );

function Sidebar({ page, open }: { page: string; open: boolean }) {
  const link = (id: string) => ({ href: `#/${id}`, 'aria-current': page === id ? ('page' as const) : undefined });
  return (
    <nav aria-label="Charts" id="menu" className={open ? 'open' : ''}>
      <a className="brand" href="#/">
        <Logo />
        agile-metrics
      </a>
      <div className="menu-scroll">
        {GROUPS.map((group) => (
          <div key={group.label ?? 'top'} className="menu-group">
            {group.label && <p>{group.label}</p>}
            <ul>
              {group.views.map((view) => (
                <li key={view.id}>
                  <a {...link(view.id)} title={view.subtitle}>
                    <Icon name={view.id} size={18} />
                    <strong>{view.title}</strong>
                    <span>{view.subtitle}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <ul className="settings">
        <li><a {...link('data')} title={META.data.subtitle}><Icon name="data" size={18} /><strong>{META.data.title}</strong></a></li>
        <li><a {...link('settings/datasets')}><Icon name="datasets" size={18} /><strong>Data sets</strong></a></li>
        <li><a {...link('settings/connection')}><Icon name="connection" size={18} /><strong>Jira connection</strong></a></li>
      </ul>
    </nav>
  );
}

function TopBar({ menuOpen, onMenu }: { menuOpen: boolean; onMenu: () => void }) {
  const { dataSets, dataSet, select, sync, syncNow, connection, today } = useApp();
  const theme = useThemeChoice();
  const demo = dataSet?.source.kind === 'demo';
  const daysLeft = connection.expiresOn ? toDay(connection.expiresOn) - today : null;
  const synced = dataSet?.lastSync
    ? `Synced ${longDay(toDay(dataSet.lastSync))}, ${new Date(dataSet.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    : 'Never synced';
  return (
    <div className="topbar">
      <button type="button" className="button icon-only menu-button" aria-label="Menu" aria-controls="menu" aria-expanded={menuOpen} onClick={onMenu}>
        <Icon name={menuOpen ? 'close' : 'menu'} size={18} />
      </button>
      {dataSet && (
        <label className="scope">
          <Icon name="datasets" />
          <span className="visually-hidden">Data set</span>
          <select value={dataSet.id} onChange={(e) => select(e.target.value)}>
            {dataSets.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
      )}
      <span className="spacer" />
      {daysLeft !== null && daysLeft <= 14 && !demo && (
        <a className="warning" href="#/settings/connection">
          <Icon name="alert" />
          {daysLeft < 0 ? 'Jira token expired' : `Jira token expires in ${daysLeft} days`}
        </a>
      )}
      {sync?.error && <span className="error" role="alert">{sync.error} <a href="#/settings/connection">Check the connection</a></span>}
      {dataSet && (
        <span className="hint status-text" role="status">
          {sync?.running ? `${sync.phase}${sync.done ? ` ${sync.done}${sync.total ? ` of ${sync.total}` : ''}` : ''}…` : demo ? 'Sample data' : synced}
        </span>
      )}
      {dataSet && !demo && (
        <button type="button" className={sync?.running ? 'button spinning' : 'button'} disabled={sync?.running} onClick={() => syncNow()}>
          <Icon name="sync" />
          Sync
        </button>
      )}
      <label className="theme">
        <Icon name="theme" />
        <select aria-label="Theme" value={theme} onChange={(e) => setThemeChoice(e.target.value as ThemeChoice)}>
          <option value="system">Auto</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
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
  if (!data) return <Loading />;
  if (!dataSet.mapping) {
    if (!dataSet.lastSync) return <p className="empty">This data set has not been synced yet. Use the Sync button above.</p>;
    return <MappingEditor key={dataSet.id} dataSet={dataSet} onSaved={() => {}} />;
  }
  const view = VIEWS.find((v) => v.id === page) ?? VIEWS[0];
  const Current = view.component;
  return (
    <>
      <ViewName value={view.id}>
        <Current key={`${view.id}:${dataSet.id}`} />
      </ViewName>
    </>
  );
}

const Loading = () => (
  <div className="skeleton" role="status" aria-label="Loading">
    <span />
    <span />
    <span />
  </div>
);

function Layout() {
  const { ready, error } = useApp();
  const page = useHash().replace(/^#\/?/, '') || 'dashboard';
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [page]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false);
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, []);
  if (!ready) return <Loading />;
  return (
    <div className="layout">
      <Sidebar page={page} open={menuOpen} />
      <div className="column">
        <TopBar menuOpen={menuOpen} onMenu={() => setMenuOpen(!menuOpen)} />
        <main>
          {error && <p className="error banner" role="alert">{error}</p>}
          <Page page={page} />
        </main>
      </div>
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
