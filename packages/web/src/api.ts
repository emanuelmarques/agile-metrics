import type { BoardColumn, DataSet, History, JiraStatus, RawItem, Source } from '@agile/core';

export interface ConnectionInfo {
  configured: boolean;
  siteUrl?: string;
  email?: string;
  tokenLast4?: string;
  expiresOn?: string | null;
}

export interface SyncState {
  running: boolean;
  done: number;
  total: number;
  phase: string;
  error: string | null;
  lastSync: string | null;
}

export interface DataSetData {
  items: RawItem[];
  statuses: JiraStatus[];
  boardColumns: BoardColumn[] | null;
}

export interface Named {
  id: string | number;
  name: string;
}

export interface SavedView {
  id: string;
  name: string;
  state: unknown;
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('The local server is not responding. Start agile-metrics again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { message?: string }).message ?? `Request failed (${response.status}).`);
  return data as T;
}

export const api = {
  connection: () => call<ConnectionInfo>('GET', '/api/connection'),
  saveConnection: (input: { siteUrl: string; email: string; token: string; expiresOn: string | null }) =>
    call<{ userName: string }>('PUT', '/api/connection', input),
  deleteConnection: () => call('DELETE', '/api/connection'),
  lookup: (kind: 'boards' | 'projects' | 'filters' | 'fields', q = '') =>
    call<Named[]>('GET', `/api/jira/${kind}?q=${encodeURIComponent(q)}`),
  dataSets: () => call<DataSet[]>('GET', '/api/datasets'),
  createDataSet: (input: { name: string; source: Source; history: History }) => call<DataSet>('POST', '/api/datasets', input),
  updateDataSet: (id: string, changes: Partial<DataSet>) => call<DataSet>('PUT', `/api/datasets/${id}`, changes),
  deleteDataSet: (id: string) => call('DELETE', `/api/datasets/${id}`),
  demo: () => call<DataSet>('POST', '/api/demo'),
  startSync: (id: string) => call<SyncState>('POST', `/api/datasets/${id}/sync`),
  syncState: (id: string) => call<SyncState>('GET', `/api/datasets/${id}/sync`),
  items: (id: string) => call<DataSetData>('GET', `/api/datasets/${id}/items`),
  views: (id: string) => call<SavedView[]>('GET', `/api/datasets/${id}/views`),
  saveView: (id: string, view: SavedView) => call<SavedView>('POST', `/api/datasets/${id}/views`, view),
  deleteView: (id: string, viewId: string) => call('DELETE', `/api/datasets/${id}/views/${encodeURIComponent(viewId)}`),
};
