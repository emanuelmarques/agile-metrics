import { toDay, type DataSet } from '@agile/core';
import { describe, expect, it } from 'vitest';
import { createJiraClient } from '../src/jira/client.ts';
import type { History } from '../src/jira/normalize.ts';
import { buildJql } from '../src/jira/sync.ts';
import { fakeFetch, jsonResponse, testApp, type Call } from './helpers.ts';

const dataSet = (over: Partial<DataSet> = {}): DataSet => ({
  id: 'd', name: 'D', source: { kind: 'jql', jql: 'project = A ORDER BY rank' }, history: { kind: 'all' },
  excludedTypes: null, customFields: [], mapping: null, lastSync: null, ...over,
});

const issue = (key: string, over: Record<string, unknown> = {}) => ({
  id: key.replace('A-', '100'), key,
  fields: {
    summary: `Summary ${key}`, issuetype: { name: 'Story', hierarchyLevel: 0 }, priority: { name: 'High' },
    labels: ['x'], components: [{ name: 'api' }], fixVersions: [], assignee: { displayName: 'Ada' },
    created: '2026-05-01T10:00:00.000+0100', status: { id: '3' }, resolution: null, ...over,
  },
});

/** A small Jira: two pages of issues, one changelog, with switches for failures. */
function fakeJira(options: { keys?: string[]; failSecondPage?: boolean; noBulk?: boolean } = {}) {
  const state = { keys: ['A-1', 'A-2'], failSecondPage: false, noBulk: false, ...options };
  const histories: History[] = [
    { created: '2026-05-05T10:00:00.000+0100', items: [{ fieldId: 'status', from: '2', to: '3' }] },
    { created: Date.parse('2026-05-03T09:00:00Z'), items: [{ fieldId: 'status', from: '1', to: '2' }, { field: 'Flagged', fieldId: 'customfield_1', to: '[1]', toString: 'Impediment' }] },
    { created: '2026-05-04T10:00:00.000+0100', items: [{ field: 'Flagged', fieldId: 'customfield_1', from: '[1]' }] },
  ];
  const handler = ({ url, body }: Call) => {
    const path = url.pathname;
    if (path === '/rest/api/3/myself') return jsonResponse({ displayName: 'Ada' });
    if (path === '/rest/api/3/field') return jsonResponse([{ id: 'customfield_1', name: 'Flagged' }]);
    if (path === '/rest/api/3/status') return jsonResponse([{ id: '1', name: 'To Do', statusCategory: { key: 'new' } }, { id: '3', name: 'Done', statusCategory: { key: 'done' } }]);
    if (path === '/rest/api/3/search/approximate-count') return jsonResponse({ count: state.keys.length });
    if (path === '/rest/api/3/search/jql') {
      const wanted = body.jql.startsWith('key in') ? state.keys.filter((k) => body.jql.includes(`"${k}"`)) : /updated >= -\d+m/.test(body.jql) ? [] : state.keys;
      const page = Number(body.nextPageToken ?? 0);
      if (page === 1 && state.failSecondPage) return jsonResponse({ errorMessages: ['boom'] }, 500);
      return jsonResponse({ issues: wanted.slice(page, page + 1).map((k) => issue(k)), ...(page + 1 < wanted.length ? { nextPageToken: String(page + 1) } : {}) });
    }
    if (path === '/rest/api/3/changelog/bulkfetch') {
      if (state.noBulk) return jsonResponse({}, 404);
      return jsonResponse({ issueChangeLogs: body.issueIdsOrKeys.map((id: string) => ({ issueId: id, changeHistories: histories })) });
    }
    if (path.endsWith('/changelog')) return jsonResponse({ values: histories, isLast: true });
    return jsonResponse({}, 404);
  };
  return { state, ...fakeFetch(handler) };
}

async function setup(jira: ReturnType<typeof fakeJira>) {
  const app = testApp(jira.fetch);
  await app.request('PUT', '/api/connection', { siteUrl: 'https://t.atlassian.net', email: 'a@b.c', token: 'tok' });
  const created = await app.request('POST', '/api/datasets', { name: 'Team', source: { kind: 'jql', jql: 'project = A' }, history: { kind: 'all' } });
  const id = created.json().id as string;
  const sync = async () => {
    await app.request('POST', `/api/datasets/${id}/sync`);
    for (;;) {
      const state = (await app.request('GET', `/api/datasets/${id}/sync`)).json();
      if (!state.running) return state;
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  return { ...app, id, sync, items: () => app.store.getItems(id) };
}

describe('Jira client retries', () => {
  const run = async (headers: Record<string, string>) => {
    const slept: number[] = [];
    let first = true;
    const { fetch } = fakeFetch(() => (first ? ((first = false), jsonResponse({}, 429, headers)) : jsonResponse({ ok: 1 })));
    const client = createJiraClient({ apiBase: 'https://t.atlassian.net', email: 'a', token: 'b' }, fetch, async (ms) => void slept.push(ms));
    expect(await client.get('/x')).toEqual({ ok: 1 });
    return slept;
  };
  it('honours Retry-After', async () => expect(await run({ 'retry-after': '2' })).toEqual([2000]));
  it('backs off without Retry-After', async () => expect(await run({})).toEqual([1000]));
});

describe('Jira client errors', () => {
  const failWith = async (status: number, body: unknown) => {
    const { fetch } = fakeFetch(() => jsonResponse(body, status));
    const apiBase = 'https://api.atlassian.com/ex/jira/cloud-1';
    const client = createJiraClient({ apiBase, email: 'a', token: 'b' }, fetch, async () => {});
    return client.get('/rest/agile/1.0/board/7/configuration', { q: 'payments' }).then(
      () => '',
      (error: Error) => error.message,
    );
  };
  it('says what was asked for, without the address or the search text', async () => {
    expect(await failWith(404, { errorMessages: ['No such board.'] })).toBe(
      'Jira could not find what was asked for. No such board. (Request: GET /rest/agile/1.0/board/7/configuration)',
    );
  });
  it('leaves a rejected token message as it is', async () => {
    expect(await failWith(401, {})).toBe('Jira rejected the email or token. The token may have expired or been revoked.');
  });
});

describe('creating a data set from a board', () => {
  it('refuses a board number that no board has', async () => {
    const s = await setup(fakeJira());
    const source = { kind: 'board', boardId: 0, useSubFilter: true };
    const created = await s.request('POST', '/api/datasets', { name: 'Team', source, history: { kind: 'all' } });
    expect(created.statusCode).toBe(400);
    expect(created.json().message).toBe('Choose a board, filter, project or JQL query.');
  });
});

describe('buildJql', () => {
  const today = toDay('2026-12-16');
  it('has no date clause for all history and drops ORDER BY', () => {
    expect(buildJql(dataSet(), null, today)).toBe('(project = A)');
  });
  it('keeps unfinished items and recent updates for a limited history', () => {
    expect(buildJql(dataSet({ history: { kind: 'months', months: 12 } }), null, today))
      .toBe('(project = A) AND (statusCategory != Done OR updated >= "2025-12-16")');
  });
  it('keeps "order by" inside quoted text', () => {
    expect(buildJql(dataSet({ source: { kind: 'jql', jql: 'summary ~ "order by mail"' } }), null, today))
      .toBe('(summary ~ "order by mail")');
  });
  it('uses the board filter and its sub-filter', () => {
    const board = { filterId: '42', subQuery: 'fixVersion is EMPTY', columns: [] };
    const source = { kind: 'board' as const, boardId: 7, useSubFilter: true };
    expect(buildJql(dataSet({ source }), board, today)).toBe('filter = 42 AND (fixVersion is EMPTY)');
  });
});

describe('sync', () => {
  it('reads every page and normalises the history in time order', async () => {
    const s = await setup(fakeJira());
    expect((await s.sync()).error).toBeNull();
    const [first] = s.items();
    expect(s.items().map((i) => i.key)).toEqual(['A-1', 'A-2']);
    expect(first.statusChanges.map((c) => c.to)).toEqual(['2', '3']);
    expect(first.flagChanges.map((c) => c.flagged)).toEqual([true, false]);
    expect(first).toMatchObject({ type: 'Story', priority: 'High', components: ['api'], assignee: 'Ada', url: 'https://t.atlassian.net/browse/A-1' });
    const served = (await s.request('GET', `/api/datasets/${s.id}/items`)).json();
    expect(served.statuses.map((x: any) => x.id).sort()).toEqual(['1', '2', '3']);
  });

  it('reads everything again when the connection moves to another Jira site', async () => {
    const s = await setup(fakeJira());
    await s.sync();
    await s.request('PUT', '/api/connection', { siteUrl: 'https://other.atlassian.net', email: 'a@b.c', token: 'tok' });
    await s.sync();
    expect(s.items().map((i) => i.url)).toEqual(['https://other.atlassian.net/browse/A-1', 'https://other.atlassian.net/browse/A-2']);
  });

  it('falls back to the per-issue changelog', async () => {
    const s = await setup(fakeJira({ noBulk: true }));
    await s.sync();
    expect(s.items()[0].statusChanges).toHaveLength(2);
  });

  it('leaves the previous data intact when Jira fails halfway', async () => {
    const jira = fakeJira();
    const s = await setup(jira);
    await s.sync();
    jira.state.keys = ['A-3', 'A-4'];
    jira.state.failSecondPage = true;
    await s.request('PUT', `/api/datasets/${s.id}`, { history: { kind: 'since', date: '2026-01-01' } });
    const state = await s.sync();
    expect(state.error).toContain('500');
    expect(s.items().map((i) => i.key)).toEqual(['A-1', 'A-2']);
  });

  it('removes vanished items and fetches missing ones incrementally', async () => {
    const jira = fakeJira();
    const s = await setup(jira);
    await s.sync();
    jira.state.keys = ['A-2', 'A-9'];
    await s.sync();
    expect(s.items().map((i) => i.key).sort()).toEqual(['A-2', 'A-9']);
    expect(jira.calls.some((c) => /updated >= -\d+m/.test(c.body?.jql ?? ''))).toBe(true);
  });

  it('rejects an invalid data set', async () => {
    const { request } = testApp(fakeJira().fetch);
    const res = await request('POST', '/api/datasets', { name: '', source: { kind: 'jql', jql: '' }, history: { kind: 'all' } });
    expect(res.statusCode).toBe(400);
  });
});
