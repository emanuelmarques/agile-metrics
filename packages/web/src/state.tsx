import {
  applyFilter, derive, historyStart, resolvePeriod, toDay, withHiddenStages,
  type DataSet, type Day, type Derived, type Filter, type Item, type Mapping, type Period,
} from '@agile/core';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { api, type ConnectionInfo, type DataSetData, type SyncState } from './api.ts';
import { boardHash, isGlobal, parseHash, type Route } from './route.ts';

export interface Controls {
  period: Period;
  filter: Filter;
  hiddenStages: string[];
  idealWip: { min?: number; max?: number };
}

/** Keyed by chart and option, for example "wip.showAverage". Only changed options are present. */
export type Options = Record<string, unknown>;

export const defaultControls: Controls = { period: { kind: 'last90' }, filter: {}, hiddenStages: [], idealWip: {} };
const noOptions: Options = {};

/** How one board is being looked at; kept on the server, one per board. */
interface BoardSettings {
  controls: Controls;
  dashboardHidden: string[];
}

const defaultSettings: BoardSettings = { controls: defaultControls, dashboardHidden: [] };

export interface DialogRow {
  item: Item;
  note?: string;
}

interface AppState {
  ready: boolean;
  error: string | null;
  connection: ConnectionInfo;
  dataSets: DataSet[];
  dataSet: DataSet | null;
  data: DataSetData | null;
  today: Day;
  /** Start of the synced history, when it is limited. */
  historyFrom: Day | null;
  controls: Controls;
  setControls(change: Partial<Controls>): void;
  dashboardHidden: string[];
  setDashboardHidden(hidden: string[]): void;
  /** The page named by the address. */
  page: string;
  /** The address of a page on the board being shown. */
  link(page: string): string;
  /** Choices made on individual charts, so that saved views can keep them. */
  options: Options;
  setOptions(change: (current: Options) => Options): void;
  sync: SyncState | null;
  syncNow(id?: string): Promise<void>;
  select(id: string): void;
  reload(selectId?: string): Promise<void>;
  dialog: { title: string; rows: DialogRow[] } | null;
  openItems(title: string, rows: (Item | DialogRow)[]): void;
  closeDialog(): void;
}

const Context = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(Context);
  if (!state) throw new Error('AppProvider is missing.');
  return state;
}

const STALE_AFTER_MS = 4 * 60 * 60 * 1000;

const LAST_BOARD = 'dataSet';

function useRoute(): Route {
  const hash = useSyncExternalStore(
    (notify) => {
      addEventListener('hashchange', notify);
      return () => removeEventListener('hashchange', notify);
    },
    () => location.hash,
  );
  return useMemo(() => parseHash(hash), [hash]);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionInfo>({ configured: false });
  const [dataSets, setDataSets] = useState<DataSet[]>([]);
  const [selected, setSelected] = useState<string | null>(() => localStorage.getItem(LAST_BOARD));
  // Each board keeps its own items, settings and chart options.
  const [items, setItems] = useState<Record<string, DataSetData>>({});
  const [settings, setSettings] = useState<Record<string, BoardSettings>>({});
  const [chartOptions, setChartOptions] = useState<Record<string, Options>>({});
  const [sync, setSync] = useState<(SyncState & { id: string }) | null>(null);
  const [dialog, setDialog] = useState<AppState['dialog']>(null);
  const autoSynced = useRef(new Set<string>());
  const latest = useRef(settings);
  latest.current = settings;
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const route = useRoute();

  const known = (board: string | null) => dataSets.find((d) => d.id === board);
  const dataSet = known(route.board) ?? known(selected) ?? dataSets[0] ?? null;
  const id = dataSet?.id;

  const remember = useCallback((board: string) => {
    localStorage.setItem(LAST_BOARD, board);
    setSelected(board);
  }, []);

  const select = useCallback((board: string) => {
    remember(board);
    const { page } = parseHash(location.hash);
    if (!isGlobal(page)) location.hash = boardHash(board, page);
  }, [remember]);

  // The address always names the board it shows, so it can be bookmarked. An address without one, or
  // with a board that is gone, is completed with the last board used.
  useEffect(() => {
    if (!ready || !id) return;
    remember(id);
    // Read again: the address may have moved since this page was drawn, and that move must stand.
    const { board, page } = parseHash(location.hash);
    if (!isGlobal(page) && !dataSets.some((d) => d.id === board)) {
      history.replaceState(null, '', boardHash(id, page));
      dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }, [ready, id, route, dataSets, remember]);

  useEffect(() => {
    document.title = dataSet ? `${dataSet.name} · agile-metrics` : 'agile-metrics';
  }, [dataSet?.name]);

  const load = useCallback(async (board: string) => {
    const [data, saved] = await Promise.all([api.items(board), api.settings(board)]);
    // What is already in memory is newer than what was on its way from the server.
    setSettings((all) =>
      all[board]
        ? all
        : { ...all, [board]: { controls: { ...defaultControls, ...(saved.controls as Partial<Controls>) }, dashboardHidden: saved.dashboardHidden ?? [] } },
    );
    setItems((all) => ({ ...all, [board]: data }));
  }, []);

  const reload = useCallback(async (selectId?: string) => {
    try {
      const [info, list] = await Promise.all([api.connection(), api.dataSets()]);
      setConnection(info);
      setDataSets(list);
      const exists = (board: string | null | undefined) => list.find((d) => d.id === board);
      const chosen = exists(selectId) ?? exists(parseHash(location.hash).board) ?? exists(localStorage.getItem(LAST_BOARD)) ?? list[0];
      // Settings of boards that no longer exist are forgotten.
      setSettings((all) => Object.fromEntries(Object.entries(all).filter(([board]) => exists(board))));
      if (chosen) await load(chosen.id);
      if (selectId) select(selectId);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setReady(true);
  }, [select, load]);

  useEffect(() => void reload(), [reload]);

  useEffect(() => {
    if (id) load(id).catch((e: Error) => setError(e.message));
  }, [id, load]);

  const change = useCallback((changes: Partial<BoardSettings> | ((current: BoardSettings) => Partial<BoardSettings>)) => {
    const current = id ? latest.current[id] : undefined;
    if (!id || !current) return;
    const next = { ...current, ...(typeof changes === 'function' ? changes(current) : changes) };
    latest.current = { ...latest.current, [id]: next };
    setSettings((all) => ({ ...all, [id]: next }));
    // One save at a time, so that an older one never lands last.
    saving.current = saving.current
      .then(() => api.saveSettings(id, { controls: { ...next.controls }, dashboardHidden: next.dashboardHidden }))
      .catch((e: Error) => setError(e.message));
  }, [id]);

  const setOptions = useCallback(
    (update: (current: Options) => Options) => {
      if (id) setChartOptions((all) => ({ ...all, [id]: update(all[id] ?? {}) }));
    },
    [id],
  );

  const syncNow = useCallback(async (target?: string) => {
    const syncId = target ?? id;
    if (!syncId) return;
    try {
      let state = await api.startSync(syncId);
      setSync({ ...state, id: syncId });
      while (state.running) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        state = await api.syncState(syncId);
        setSync({ ...state, id: syncId });
      }
      if (!state.error) await reload();
    } catch (e) {
      setSync({ id: syncId, running: false, done: 0, total: 0, phase: '', error: (e as Error).message, lastSync: null });
    }
  }, [id, reload]);

  // Refresh on open when the data is more than four hours old.
  useEffect(() => {
    if (!dataSet?.mapping || dataSet.source.kind === 'demo' || !connection.configured || autoSynced.current.has(dataSet.id)) return;
    autoSynced.current.add(dataSet.id);
    if (!dataSet.lastSync || Date.now() - Date.parse(dataSet.lastSync) > STALE_AFTER_MS) void syncNow(dataSet.id);
  }, [dataSet, connection, syncNow]);

  const current = (id && settings[id]) || defaultSettings;
  const options = (id && chartOptions[id]) || noOptions;
  const today = toDay(new Date());
  const historyFrom = dataSet ? historyStart(dataSet.history, today) : null;

  const openItems = useCallback((title: string, rows: (Item | DialogRow)[]) => {
    setDialog({ title, rows: rows.map((r) => ('item' in r ? r : { item: r })) });
  }, []);

  // The list of items belongs to the page it was opened on, so leaving the page closes it.
  useEffect(() => {
    const close = () => setDialog(null);
    addEventListener('hashchange', close);
    return () => removeEventListener('hashchange', close);
  }, []);

  return (
    <Context
      value={{
        ready, error, connection, dataSets, dataSet,
        data: id && items[id] && settings[id] ? items[id] : null,
        today, historyFrom, options, setOptions,
        controls: current.controls,
        setControls: (changes) => change((board) => ({ controls: { ...board.controls, ...changes } })),
        dashboardHidden: current.dashboardHidden,
        setDashboardHidden: (dashboardHidden) => change({ dashboardHidden }),
        page: route.page,
        link: (page) => (id && !isGlobal(page) ? boardHash(id, page) : `#/${page}`),
        sync: sync && sync.id === id ? sync : null,
        syncNow, select, reload, dialog, openItems,
        closeDialog: () => setDialog(null),
      }}
    >
      {children}
    </Context>
  );
}

/** The chart being shown; it prefixes the names of its options. */
export const ViewName = createContext('');

/** Like useState, for a choice made on a chart. */
export function useOption<T>(name: string, initial: T): [T, (value: T) => void] {
  const { options, setOptions } = useApp();
  const key = `${useContext(ViewName)}.${name}`;
  const value = key in options ? (options[key] as T) : initial;
  return [value, (next) => setOptions((current) => ({ ...current, [key]: next }))];
}

export interface ViewData {
  mapping: Mapping;
  /** Items after the global and per-chart filters, with hidden stages merged. */
  items: Item[];
  derived: Derived;
  range: { from: Day; to: Day };
}

const emptyMapping: Mapping = { stages: [], discardedStatusIds: [], discardedResolutions: [] };

/** Derived data for one view: global controls combined with the view's own filter and stages. */
export function useViewData(local: { filter?: Filter; hiddenStages?: string[] } = {}): ViewData {
  const { data, dataSet, controls, today, historyFrom } = useApp();
  const mapping = dataSet?.mapping ?? emptyMapping;
  const hidden = [...controls.hiddenStages, ...(local.hiddenStages ?? [])].join('|');
  const excluded = dataSet?.excludedTypes ?? null;

  const { shown, derived } = useMemo(() => {
    const shown = withHiddenStages(mapping, hidden ? hidden.split('|') : []);
    return { shown, derived: derive(data?.items ?? [], shown, { today, historyStart: historyFrom, excludedTypes: excluded }) };
  }, [data, mapping, hidden, today, historyFrom, excluded]);

  const filterKey = JSON.stringify([controls.filter, local.filter ?? {}]);
  const items = useMemo(
    () => (JSON.parse(filterKey) as Filter[]).reduce(applyFilter, derived.items),
    [derived, filterKey],
  );

  return { mapping: shown, items, derived, range: resolvePeriod(controls.period, today, items) };
}
