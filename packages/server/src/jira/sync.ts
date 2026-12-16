import { dayToIso, historyStart, toDay, type BoardColumn, type DataSet, type Day, type RawItem } from '@agile/core';
import type { Deps } from '../app.ts';
import { createJiraClient, JiraError, type JiraClient } from './client.ts';
import { normalizeItem, usedStatuses, type History } from './normalize.ts';

export interface BoardConfig {
  filterId: string;
  subQuery: string;
  columns: BoardColumn[];
}

export type Progress = (done: number, total: number, phase: string) => void;

export async function getBoardConfig(client: JiraClient, boardId: number): Promise<BoardConfig> {
  const config = await client.get(`/rest/agile/1.0/board/${boardId}/configuration`);
  return {
    filterId: String(config.filter.id),
    subQuery: config.subQuery?.query ?? '',
    columns: config.columnConfig.columns.map((c: any) => ({ name: c.name, statusIds: c.statuses.map((s: any) => String(s.id)) })),
  };
}

function stripOrderBy(jql: string): string {
  // Blank out quoted text first, so that an "order by" inside a search string is left alone.
  const masked = jql.replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/g, (quoted) => '_'.repeat(quoted.length));
  const at = masked.search(/\border\s+by\b/i);
  return (at < 0 ? jql : jql.slice(0, at)).trim();
}

const quote = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export function buildJql(dataSet: DataSet, board: BoardConfig | null, today: Day): string {
  const { source } = dataSet;
  let base: string;
  if (source.kind === 'board') {
    if (!board) throw new Error('Board configuration is missing.');
    base = `filter = ${Number(board.filterId)}`;
    if (source.useSubFilter && board.subQuery) base += ` AND (${stripOrderBy(board.subQuery)})`;
  } else if (source.kind === 'filter') base = `filter = ${Number(source.filterId)}`;
  else if (source.kind === 'jql') base = `(${stripOrderBy(source.jql)})`;
  else if (source.kind === 'project') base = `project = ${quote(source.projectKey)}`;
  else throw new Error('Sample data is not synced with Jira.');

  const start = historyStart(dataSet.history, today);
  // "resolution" is often left empty by workflows, so the status category and the update date are used instead.
  return start === null ? base : `${base} AND (statusCategory != Done OR updated >= "${dayToIso(start)}")`;
}

async function search(client: JiraClient, jql: string, fields: string[], maxResults: number, onPage: (n: number) => void) {
  const issues: any[] = [];
  const seenTokens = new Set<string>();
  let nextPageToken: string | undefined;
  do {
    const page: any = await client.post('/rest/api/3/search/jql', { jql, fields, maxResults, ...(nextPageToken ? { nextPageToken } : {}) });
    issues.push(...page.issues);
    onPage(issues.length);
    nextPageToken = page.nextPageToken;
    // A repeated token would loop forever.
    if (nextPageToken && seenTokens.has(nextPageToken)) throw new JiraError(502, 'Jira returned the same page twice. Sync again.');
    if (nextPageToken) seenTokens.add(nextPageToken);
  } while (nextPageToken);
  return issues;
}

async function changelogs(client: JiraClient, issues: any[], fieldIds: string[], onProgress: Progress) {
  const byId = new Map<string, History[]>(issues.map((i) => [String(i.id), []]));
  try {
    for (let from = 0; from < issues.length; from += 1000) {
      const ids = issues.slice(from, from + 1000).map((i) => String(i.id));
      let nextPageToken: string | undefined;
      do {
        const page: any = await client.post('/rest/api/3/changelog/bulkfetch', {
          issueIdsOrKeys: ids, fieldIds, maxResults: 1000, ...(nextPageToken ? { nextPageToken } : {}),
        });
        for (const log of page.issueChangeLogs) byId.get(String(log.issueId))?.push(...log.changeHistories);
        nextPageToken = page.nextPageToken;
      } while (nextPageToken);
      onProgress(Math.min(from + 1000, issues.length), issues.length, 'Reading history');
    }
  } catch (error) {
    if (!(error instanceof JiraError) || ![404, 405].includes(error.status)) throw error;
    for (const [index, issue] of issues.entries()) {
      const histories: History[] = [];
      for (;;) {
        const page: any = await client.get(`/rest/api/3/issue/${encodeURIComponent(issue.key)}/changelog`, { startAt: histories.length, maxResults: 100 });
        histories.push(...page.values);
        if (page.isLast !== false || page.values.length === 0) break;
      }
      byId.set(String(issue.id), histories);
      onProgress(index + 1, issues.length, 'Reading history');
    }
  }
  return byId;
}

export async function connectedClient({ store, secrets, fetch, sleep }: Deps) {
  const connection = store.getConnection();
  if (!connection) throw new JiraError(400, 'Connect to Jira first.');
  const token = await secrets.open(connection.sealedToken);
  return { connection, client: createJiraClient({ apiBase: connection.apiBase, email: connection.email, token }, fetch, sleep) };
}

export async function syncDataSet(deps: Deps, dataSetId: string, onProgress: Progress): Promise<void> {
  const { store } = deps;
  const dataSet = store.getDataSet(dataSetId);
  if (!dataSet || dataSet.source.kind === 'demo') return;
  const { connection, client } = await connectedClient(deps);
  const startedAt = new Date();

  onProgress(0, 0, 'Preparing');
  const fieldList: any[] = await client.get('/rest/api/3/field');
  const flaggedFieldId: string | null = fieldList.find((f) => f.name === 'Flagged')?.id ?? null;
  const board = dataSet.source.kind === 'board' ? await getBoardConfig(client, dataSet.source.boardId) : null;
  const jql = buildJql(dataSet, board, toDay(startedAt));
  const fields = [
    'summary', 'issuetype', 'priority', 'labels', 'components', 'fixVersions', 'assignee', 'created', 'status', 'resolution',
    ...(flaggedFieldId ? [flaggedFieldId] : []),
    ...dataSet.customFields.map((f) => f.id),
  ];

  // What the stored items were built from; if it changes, everything is read again.
  const signature = JSON.stringify([connection.siteUrl, dataSet.source, dataSet.history, dataSet.customFields.map((f) => f.id)]);
  const previous = store.getMeta(dataSetId);
  const stored = store.getItems(dataSetId);
  const full = !dataSet.lastSync || previous.signature !== signature;
  const total: number = await client.post('/rest/api/3/search/approximate-count', { jql }).then((r: any) => r.count, () => 0);
  const count = (n: number) => onProgress(n, Math.max(n, total), 'Reading items');

  let issues: any[];
  let kept: RawItem[] = [];
  if (full) {
    issues = await search(client, jql, fields, 100, count);
  } else {
    // Relative minutes avoid any disagreement about time zones. The hour of margin covers clock drift.
    const minutes = Math.ceil((startedAt.getTime() - Date.parse(dataSet.lastSync!)) / 60_000) + 60;
    issues = await search(client, `${jql} AND updated >= -${minutes}m`, fields, 100, count);
    const keys = new Set((await search(client, jql, ['key'], 5000, () => {})).map((i) => i.key as string));
    const fetched = new Set(issues.map((i) => i.key as string));
    kept = stored.filter((item) => keys.has(item.key) && !fetched.has(item.key));
    const have = new Set([...fetched, ...kept.map((item) => item.key)]);
    const missing = [...keys].filter((key) => !have.has(key));
    for (let from = 0; from < missing.length; from += 100) {
      const list = missing.slice(from, from + 100).map(quote).join(',');
      issues.push(...(await search(client, `key in (${list})`, fields, 100, () => {})));
    }
  }

  const statusNames = new Map<string, string>(previous.statuses.map((s) => [s.id, s.name]));
  const logs = await changelogs(client, issues, ['status', ...(flaggedFieldId ? [flaggedFieldId] : [])], onProgress);
  for (const histories of logs.values()) {
    for (const item of histories.flatMap((h) => h.items)) {
      if ((item.fieldId ?? item.field) !== 'status') continue;
      if (Object.hasOwn(item, 'fromString')) statusNames.set(String(item.from), String(item.fromString));
      if (Object.hasOwn(item, 'toString')) statusNames.set(String(item.to), String(item['toString']));
    }
  }
  const context = { siteUrl: connection.siteUrl, flaggedFieldId, customFields: dataSet.customFields };
  const items = [...kept, ...issues.map((issue) => normalizeItem(issue, logs.get(String(issue.id)) ?? [], context))];
  items.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }));

  const statuses = usedStatuses(await client.get('/rest/api/3/status'), items, statusNames, board?.columns ?? null);
  store.replaceItems(dataSetId, items, { statuses, boardColumns: board?.columns ?? null, signature }, startedAt.toISOString());
}
