import { expect, test, type Page } from '@playwright/test';
import { META, type ViewId } from '../packages/web/src/views/meta.ts';

/**
 * The screens with a Jira connection, answered in the browser so no real Jira is involved. The data set
 * holds started items only: nothing was ever finished.
 */
async function pretendJira(page: Page, existing = false) {
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  const statuses = [
    { id: '1', name: 'To Do', category: 'new' },
    { id: '2', name: 'Doing', category: 'indeterminate' },
    { id: '3', name: 'Done', category: 'done' },
  ];
  const items = [1, 2].map((n) => ({
    id: String(n), key: `ABC-${n}`, summary: `Item ${n}`, url: `https://team.atlassian.net/browse/ABC-${n}`, type: 'Story', typeLevel: 0,
    priority: 'High', labels: [], components: [], fixVersions: [], assignee: 'Ada', custom: {}, created: at(20), statusId: '2', resolution: '',
    statusChanges: [{ at: at(10 * n), from: '1', to: '2' }], flagChanges: [],
  }));
  const mapping = {
    stages: statuses.map((s) => ({
      id: `stage-${s.id}`, name: s.name, queue: false, statusIds: [s.id],
      kind: s.category === 'new' ? 'not_started' : s.category === 'done' ? 'done' : 'active',
    })),
    discardedStatusIds: [],
    discardedResolutions: [],
  };
  let dataSet: Record<string, unknown> | null = existing
    ? { id: 'd1', name: 'Team board', source: { kind: 'board', boardId: 1, useSubFilter: true }, history: { kind: 'all' }, excludedTypes: null, customFields: [], mapping, lastSync: at(0) }
    : null;

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === '/api/connection') return json({ configured: true, siteUrl: 'https://team.atlassian.net', email: 'a@b.c', tokenLast4: 'abcd', expiresOn: null });
    if (path === '/api/jira/boards') {
      const q = new URL(request.url()).searchParams.get('q') ?? '';
      const boards = [{ id: 1, name: 'Team board' }, { id: 2, name: 'Payments board' }];
      return json(boards.filter((b) => b.name.toLowerCase().includes(q.toLowerCase())));
    }
    if (path === '/api/jira/fields') return json([]);
    if (path === '/api/datasets' && request.method() === 'GET') return json(dataSet ? [dataSet] : []);
    if (path === '/api/datasets') {
      dataSet = { id: 'd1', excludedTypes: null, customFields: [], mapping: null, lastSync: null, ...request.postDataJSON() };
      return json(dataSet);
    }
    if (path === '/api/datasets/d1' && request.method() === 'PUT') return json((dataSet = { ...dataSet, ...request.postDataJSON() }));
    if (path === '/api/datasets/d1/items') return json(dataSet?.lastSync ? { items, statuses, boardColumns: null } : { items: [], statuses: [], boardColumns: null });
    if (path === '/api/datasets/d1/views') return json([]);
    if (path === '/api/datasets/d1/settings') return json({});
    if (path === '/api/datasets/d1/sync') {
      const running = request.method() === 'POST';
      if (!running) dataSet = { ...dataSet, lastSync: at(0) };
      return json({ running, done: 0, total: 0, phase: 'Reading items', error: null, lastSync: null });
    }
    return route.fulfill({ status: 404, json: { message: `Unexpected ${path}` } });
  });
}

test('the guided setup stays on screen until the stages are confirmed', async ({ page }) => {
  await pretendJira(page);
  await page.goto('/');
  await page.getByRole('listbox', { name: 'boards' }).selectOption('1');
  await page.getByRole('button', { name: 'Create and sync' }).click();
  await expect(page.getByRole('heading', { name: 'Workflow stages' })).toBeVisible();
  await expect(page.locator('.steps li[aria-current]')).toHaveText('Confirm the stages');
  await page.getByRole('button', { name: 'Save stages' }).click();
  await expect(page.getByRole('heading', { level: 1, name: META.dashboard.title })).toBeVisible();
});

test('a sync does not throw away stage changes that are not saved yet', async ({ page }) => {
  await pretendJira(page, true);
  await page.goto('/#/settings/stages');
  const name = page.getByLabel('Stage name').nth(1);
  await name.fill('Building');
  const reloaded = page.waitForResponse((response) => response.url().endsWith('/api/datasets/d1/items'));
  await page.getByRole('button', { name: 'Sync', exact: true }).click();
  await reloaded;
  await expect(page.getByRole('button', { name: 'Sync', exact: true })).toBeEnabled();
  await page.waitForTimeout(300);
  await expect(name).toHaveValue('Building');
});

test('with nothing finished yet, every page says so instead of showing broken numbers', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  await pretendJira(page, true);
  for (const id of Object.keys(META) as ViewId[]) {
    await page.goto(`/#/${id}`);
    await expect(page.getByRole('heading', { level: 1, name: META[id].title })).toBeVisible();
    await expect(page.locator('main'), id).not.toContainText(/NaN|Infinity|undefined/);
  }
  expect(errors).toEqual([]);
});

/** The sources sent when a data set is created. */
function createdSources(page: Page) {
  const sources: unknown[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/datasets') sources.push(request.postDataJSON().source);
  });
  return sources;
}

test('a board that was only searched for is not taken as chosen', async ({ page }) => {
  await pretendJira(page);
  const sources = createdSources(page);
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Search boards' }).fill('payments');
  const list = page.getByRole('listbox', { name: 'boards' });
  await expect(list.locator('option')).toHaveText(['Payments board']);
  expect(await list.evaluate((el: HTMLSelectElement) => el.selectedIndex)).toBe(-1);
  await page.getByLabel('Name').fill('Payments');
  await page.getByRole('button', { name: 'Create and sync' }).click();
  await page.waitForTimeout(300);
  expect(sources).toEqual([]);

  await list.locator('option').click();
  await page.getByRole('button', { name: 'Create and sync' }).click();
  await expect.poll(() => sources).toEqual([{ kind: 'board', boardId: 2, useSubFilter: true }]);
});

test('a chosen board that a new search hides has to be chosen again', async ({ page }) => {
  await pretendJira(page);
  const sources = createdSources(page);
  await page.goto('/');
  const list = page.getByRole('listbox', { name: 'boards' });
  await list.selectOption('1');
  await page.getByRole('searchbox', { name: 'Search boards' }).fill('payments');
  await expect(list.locator('option')).toHaveText(['Payments board']);
  await page.getByRole('button', { name: 'Create and sync' }).click();
  await page.waitForTimeout(300);
  expect(sources).toEqual([]);
});
