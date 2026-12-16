import {
  applyFilter, derive, historyStart, resolvePeriod, toDay, withHiddenStages,
  type DataSet, type Day, type Derived, type Filter, type Item, type Mapping, type Period,
} from '@agile/core';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, type ConnectionInfo, type DataSetData, type SyncState } from './api.ts';

export interface Controls {
  period: Period;
  filter: Filter;
  hiddenStages: string[];
  idealWip: { min?: number; max?: number };
}

/** Keyed by chart and option, for example "wip.showAverage". Only changed options are present. */
export type Options = Record<string, unknown>;

export const defaultControls: Controls = { period: { kind: 'last90' }, filter: {}, hiddenStages: [], idealWip: {} };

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

function remembered(key: string): string | null {
  return localStorage.getItem(key);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionInfo>({ configured: false });
  const [dataSets, setDataSets] = useState<DataSet[]>([]);
  const [selected, setSelected] = useState<string | null>(remembered('dataSet'));
  const [data, setData] = useState<{ id: string; data: DataSetData } | null>(null);
  const [controls, setAll] = useState<Controls>(defaultControls);
  const [options, setOptions] = useState<Options>({});
  const [sync, setSync] = useState<(SyncState & { id: string }) | null>(null);
  const [dialog, setDialog] = useState<AppState['dialog']>(null);
  const autoSynced = useRef(new Set<string>());

  const dataSet = dataSets.find((d) => d.id === selected) ?? dataSets[0] ?? null;
  const id = dataSet?.id;

  const select = useCallback((next: string) => {
    localStorage.setItem('dataSet', next);
    setSelected(next);
    setAll((c) => ({ ...c, filter: {}, hiddenStages: [] }));
    setOptions({});
  }, []);

  const reload = useCallback(async (selectId?: string) => {
    try {
      const [info, list] = await Promise.all([api.connection(), api.dataSets()]);
      setConnection(info);
      setDataSets(list);
      if (selectId) select(selectId);
      const current = selectId ?? remembered('dataSet') ?? list[0]?.id;
      const chosen = list.find((d) => d.id === current) ?? list[0];
      if (chosen) setData({ id: chosen.id, data: await api.items(chosen.id) });
      else setData(null);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setReady(true);
  }, [select]);

  useEffect(() => void reload(), [reload]);

  useEffect(() => {
    if (!id) return;
    api.items(id).then((d) => setData({ id, data: d }), (e: Error) => setError(e.message));
  }, [id]);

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
        data: data && data.id === id ? data.data : null,
        today, historyFrom, controls, options, setOptions,
        setControls: (change) => setAll((c) => ({ ...c, ...change })),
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
