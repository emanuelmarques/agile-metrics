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
    if (path === '/api/jira/boards') return json([{ id: 1, name: 'Team board' }]);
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
