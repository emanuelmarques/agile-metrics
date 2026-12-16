import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { demoData } from '../packages/server/src/demo.ts';
import { openStore } from '../packages/server/src/store.ts';
import { toDay } from '../packages/core/src/days.ts';
import { META } from '../packages/web/src/views/meta.ts';

test.beforeAll(async ({ request }) => {
  await request.delete('/api/datasets/demo');
  await request.delete('/api/datasets/second');
  expect((await request.post('/api/demo')).ok()).toBe(true);
  // A second board with the same made-up items, written straight into the test server's data.
  const { dataset, items, statuses } = demoData(toDay(new Date()));
  const store = openStore(join(tmpdir(), 'agile-metrics-e2e'));
  store.saveDataSet({ ...dataset, id: 'second', name: 'Second team' });
  store.replaceItems('second', items, { statuses, boardColumns: null }, new Date().toISOString());
  store.close();
});

test.afterAll(async ({ request }) => {
  await request.delete('/api/datasets/second');
});

test.beforeEach(async ({ request }) => {
  await request.put('/api/datasets/demo/settings', { data: {} });
  await request.put('/api/datasets/second/settings', { data: {} });
});

const controls = (page: Page) => page.getByLabel('Controls for all charts');
const boardPicker = (page: Page) => page.getByRole('combobox', { name: 'Board', exact: true });
const saved = (page: Page) => page.waitForResponse((r) => r.url().endsWith('/settings') && r.request().method() === 'PUT');

test('each board keeps its own period and target WIP, also after a reload', async ({ page }) => {
  await page.goto('/#/b/demo/wip');
  await controls(page).getByLabel('Period').selectOption('last30');
  await controls(page).getByText('Target WIP').click();
  const stored = saved(page);
  await controls(page).getByLabel('Maximum').fill('4');
  await stored;

  await boardPicker(page).selectOption('second');
  await expect(page).toHaveURL(/#\/b\/second\/wip$/);
  await expect(controls(page).getByLabel('Period')).toHaveValue('last90');
  await controls(page).getByText('Target WIP').click();
  await expect(controls(page).getByLabel('Maximum')).toHaveValue('');

  await boardPicker(page).selectOption('demo');
  await page.reload();
  await expect(controls(page).getByLabel('Period')).toHaveValue('last30');
  await controls(page).getByText('Target WIP').click();
  await expect(controls(page).getByLabel('Maximum')).toHaveValue('4');
});

test('each board keeps its own filters', async ({ page }) => {
  await page.goto('/#/b/demo/throughput');
  await controls(page).getByText('Filters', { exact: true }).click();
  const stored = saved(page);
  await controls(page).getByLabel('Epic').check();
  await stored;
  await expect(page.locator('p.empty')).toBeVisible();

  await boardPicker(page).selectOption('second');
  await expect(page.locator('.chart canvas').first()).toBeVisible();
  await boardPicker(page).selectOption('demo');
  await expect(page.locator('p.empty')).toBeVisible();
});

test('a block hidden on one dashboard stays on the others', async ({ page }) => {
  const block = page.getByRole('heading', { level: 2, name: 'Next 30 days' });
  await page.goto('/#/b/demo/dashboard');
  const stored = saved(page);
  await page.getByRole('button', { name: 'Hide Next 30 days' }).click();
  await stored;

  await boardPicker(page).selectOption('second');
  await expect(block).toBeVisible();
  await boardPicker(page).selectOption('demo');
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Cycle time' })).toBeVisible();
  await expect(block).toHaveCount(0);
});

test('the address says which board is shown', async ({ page, context }) => {
  await page.goto('/#/b/second/wip');
  await expect(boardPicker(page)).toHaveValue('second');
  await expect(page).toHaveTitle('Second team · agile-metrics');

  // Another tab can show another board at the same time.
  const other = await context.newPage();
  await other.goto('/#/b/demo/wip');
  await expect(boardPicker(other)).toHaveValue('demo');
  await page.reload();
  await expect(boardPicker(page)).toHaveValue('second');

  // Links in the menu stay on the board.
  await page.getByRole('navigation', { name: 'Charts' }).getByRole('link', { name: /Aging WIP/ }).click();
  await expect(page).toHaveURL(/#\/b\/second\/aging-wip$/);
});

test('an address without a board, or with one that is gone, goes to the last board used', async ({ page }) => {
  await page.goto('/#/b/second/wip');
  await expect(boardPicker(page)).toHaveValue('second');
  await page.goto('/#/throughput');
  await expect(page).toHaveURL(/#\/b\/second\/throughput$/);
  await page.goto('/#/b/deleted-long-ago/wip');
  await expect(page).toHaveURL(/#\/b\/second\/wip$/);
});

test('going back returns to the board seen before', async ({ page }) => {
  await page.goto('/#/b/demo/wip');
  await expect(boardPicker(page)).toHaveValue('demo');
  await boardPicker(page).selectOption('second');
  await expect(page).toHaveURL(/#\/b\/second\/wip$/);
  await page.goBack();
  await expect(boardPicker(page)).toHaveValue('demo');
  await expect(page.getByRole('heading', { level: 1, name: META.wip.title })).toBeVisible();
});

test('a move made while the page is still settling is not undone', async ({ page }) => {
  // Moves on the instant the first title appears, before the app has finished completing the address.
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('h1')) return;
      observer.disconnect();
      location.hash = '#/aging-wip';
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/#/throughput');
  await expect(page).toHaveURL(/#\/b\/[^/]+\/aging-wip$/);
  await expect(page.getByRole('heading', { level: 1, name: META['aging-wip'].title })).toBeVisible();
});

test('the board is chosen in a dropdown at the top that says what it is', async ({ page }) => {
  await page.goto('/#/b/demo/wip');
  const top = page.locator('.topbar');
  await expect(top.getByText('Board', { exact: true })).toBeVisible();
  await expect(boardPicker(page).locator('option')).toHaveText(['Sample data', 'Second team']);
});
