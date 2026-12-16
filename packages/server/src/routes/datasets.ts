import { randomUUID } from 'node:crypto';
import { toDay, type DataSet, type History, type Source } from '@agile/core';
import type { FastifyInstance } from 'fastify';
import type { Deps } from '../app.ts';
import { demoData } from '../demo.ts';
import { syncDataSet } from '../jira/sync.ts';

interface SyncState {
  running: boolean;
  done: number;
  total: number;
  phase: string;
  error: string | null;
}

const idle: SyncState = { running: false, done: 0, total: 0, phase: '', error: null };

function sourceProblem(source: Source | undefined): string | null {
  if (source?.kind === 'board' && Number.isInteger(source.boardId) && source.boardId > 0) return null;
  if (source?.kind === 'filter' && /^\d+$/.test(source.filterId)) return null;
  if (source?.kind === 'jql' && source.jql?.trim()) return null;
  if (source?.kind === 'project' && source.projectKey?.trim()) return null;
  if (source?.kind === 'demo') return null;
  return 'Choose a board, filter, project or JQL query.';
}

function historyProblem(history: History | undefined): string | null {
  if (history?.kind === 'all') return null;
  if (history?.kind === 'months' && Number.isInteger(history.months) && history.months > 0 && history.months <= 600) return null;
  if (history?.kind === 'since' && /^\d{4}-\d{2}-\d{2}$/.test(history.date) && !Number.isNaN(Date.parse(history.date))) return null;
  return 'Choose how much history to read.';
}

const problem = (dataSet: DataSet) =>
  (dataSet.name.trim() ? null : 'Give the data set a name.') ?? sourceProblem(dataSet.source) ?? historyProblem(dataSet.history);

export function dataSetRoutes(app: FastifyInstance, deps: Deps) {
  const { store } = deps;
  const syncs = new Map<string, SyncState>();
  type ById = { Params: { id: string }; Body: Partial<DataSet> };

  const find = (id: string) => {
    const dataSet = store.getDataSet(id);
    if (!dataSet) throw Object.assign(new Error('Data set not found.'), { statusCode: 404 });
    return dataSet;
  };

  const save = (dataSet: DataSet) => {
    const message = problem(dataSet);
    if (message) throw Object.assign(new Error(message), { statusCode: 400 });
    store.saveDataSet(dataSet);
    return dataSet;
  };

  const editable = (body: Partial<DataSet>) => {
    const { name, source, history, excludedTypes, customFields, mapping } = body ?? {};
    return Object.fromEntries(
      Object.entries({ name, source, history, excludedTypes, customFields, mapping }).filter(([, v]) => v !== undefined),
    );
  };

  app.get('/api/datasets', async () => store.listDataSets());

  app.post('/api/demo', async () => {
    const { dataset, items, statuses } = demoData(toDay(new Date()));
    store.saveDataSet(dataset);
    store.replaceItems(dataset.id, items, { statuses, boardColumns: null }, new Date().toISOString());
    return store.getDataSet(dataset.id);
  });

  app.post<ById>('/api/datasets', async (request) =>
    save({
      id: randomUUID(), name: '', source: { kind: 'jql', jql: '' }, history: { kind: 'months', months: 12 },
      excludedTypes: null, customFields: [], mapping: null, lastSync: null,
      ...editable(request.body),
    }),
  );

  app.put<ById>('/api/datasets/:id', async (request) => save({ ...find(request.params.id), ...editable(request.body) }));

  app.delete<ById>('/api/datasets/:id', async (request) => {
    store.deleteDataSet(request.params.id);
    return { ok: true };
  });

  app.post<ById>('/api/datasets/:id/sync', async (request) => {
    const { id } = find(request.params.id);
    if (!syncs.get(id)?.running) {
      const state: SyncState = { ...idle, running: true, phase: 'Preparing' };
      syncs.set(id, state);
      syncDataSet(deps, id, (done, total, phase) => Object.assign(state, { done, total, phase }))
        .catch((error: Error) => (state.error = error.message))
        .finally(() => (state.running = false));
    }
    return syncs.get(id);
  });

  app.get<ById>('/api/datasets/:id/sync', async (request) => {
    const { id, lastSync } = find(request.params.id);
    return { ...(syncs.get(id) ?? idle), lastSync };
  });

  // How each board is being looked at: period, filters, target WIP and so on.
  app.get<ById>('/api/datasets/:id/settings', async (request) => store.getSettings(find(request.params.id).id) ?? {});

  app.put<{ Params: { id: string }; Body: unknown }>('/api/datasets/:id/settings', async (request) => {
    const { id } = find(request.params.id);
    const settings = request.body;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      throw Object.assign(new Error('Settings must be an object.'), { statusCode: 400 });
    }
    store.saveSettings(id, settings);
    return { ok: true };
  });

  app.get<ById>('/api/datasets/:id/views', async (request) => store.listViews(find(request.params.id).id));

  app.post<{ Params: { id: string }; Body: { id?: string; name?: string; state?: unknown } }>('/api/datasets/:id/views', async (request) => {
    const { id } = find(request.params.id);
    const name = String(request.body?.name ?? '').trim().slice(0, 80);
    if (!name || !request.body?.id) throw Object.assign(new Error('Give the view a name.'), { statusCode: 400 });
    const view = { id: String(request.body.id), name, state: request.body.state ?? {} };
    store.saveView(id, view);
    return view;
  });

  app.delete<{ Params: { id: string; viewId: string } }>('/api/datasets/:id/views/:viewId', async (request) => {
    store.deleteView(request.params.id, request.params.viewId);
    return { ok: true };
  });

  app.get<ById>('/api/datasets/:id/items', async (request) => {
    const { id } = find(request.params.id);
    const { statuses, boardColumns } = store.getMeta(id);
    return { items: store.getItems(id), statuses, boardColumns };
  });
}
