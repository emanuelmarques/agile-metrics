import { expect, test, type Page } from '@playwright/test';
import { META, type ViewId } from '../packages/web/src/views/meta.ts';

const CHARTS = (Object.keys(META) as ViewId[]).filter((id) => !['dashboard', 'people', 'data'].includes(id));

test.beforeAll(async ({ request }) => {
  // Views saved by an earlier, interrupted run are removed with the data set.
  await request.delete('/api/datasets/demo');
  expect((await request.post('/api/demo')).ok()).toBe(true);
});

// Settings are remembered per board, so each test starts from the defaults.
test.beforeEach(async ({ request }) => {
  await request.put('/api/datasets/demo/settings', { data: {} });
});

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Epics are left out of the metrics, so filtering on them matches nothing. */
async function filterOnEpics(page: Page) {
  const controls = page.getByLabel('Controls for all charts');
  await controls.getByText('Filters', { exact: true }).click();
  await controls.getByLabel('Epic').check();
}

for (const id of CHARTS) {
  test(`${META[id].title} draws a chart and says when nothing matches`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/#/${id}`);
    await expect(page.getByRole('heading', { level: 1, name: META[id].title })).toBeVisible();
    await expect(page.locator('.chart canvas').first()).toBeVisible();

    await filterOnEpics(page);
    await expect(page.locator('p.empty')).toBeVisible();
    await expect(page.locator('.chart')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('the data table lists the items and exports them', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/#/data');
  await expect(page.getByRole('cell', { name: 'DEMO-1', exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('agile-metrics-basic.csv');
  expect(errors).toEqual([]);
});

test('a saved view brings back the chart and its filters', async ({ page }) => {
  await page.goto('/#/throughput');
  const controls = page.getByLabel('Controls for all charts');
  await controls.getByLabel('Period').selectOption('last30');
  await controls.getByText('Saved views').click();
  await controls.getByLabel('View name').fill('Recent delivery');
  await controls.getByRole('button', { name: 'Save' }).click();
  await expect(controls.getByRole('button', { name: 'Recent delivery', exact: true })).toBeVisible();

  await page.goto('/#/wip');
  await page.reload();
  await controls.getByText('Saved views').click();
  await controls.getByRole('button', { name: 'Recent delivery', exact: true }).click();
  await expect(page).toHaveURL(/#\/b\/demo\/throughput$/);
  await expect(controls.getByLabel('Period')).toHaveValue('last30');
  await expect(controls.getByLabel('View name')).toBeHidden();
  await controls.getByText('Saved views').click();
  await controls.getByRole('button', { name: 'Delete Recent delivery' }).click();
});

test('the dashboard is the first page, and its blocks can be hidden', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: META.dashboard.title })).toBeVisible();
  for (const block of ['Cycle time', 'Next 30 days', 'Work in progress today', 'Started and finished', 'Work item age', 'Needs attention']) {
    await expect(page.getByRole('heading', { level: 2, name: block })).toBeVisible();
  }
  await expect(page.locator('.tile canvas').first()).toBeVisible();
  await expect(page.getByRole('cell', { name: /^DEMO-/ }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Hide Next 30 days' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Cycle time' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Next 30 days' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show Next 30 days' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Next 30 days' })).toBeVisible();

  await filterOnEpics(page);
  await expect(page.locator('p.empty')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a saved view also brings back the options and filters of that chart', async ({ page }) => {
  await page.goto('/#/cycle-time-scatterplot');
  const controls = page.getByLabel('Controls for all charts');
  const chart = page.getByLabel('Controls for this chart');
  await chart.getByLabel('Unit').selectOption('week');
  await chart.getByText('Chart filters').click();
  await chart.getByLabel('Bug').check();
  await controls.getByText('Saved views').click();
  await controls.getByLabel('View name').fill('Bugs in weeks');
  await controls.getByRole('button', { name: 'Save' }).click();
  await expect(controls.getByRole('button', { name: 'Bugs in weeks', exact: true })).toBeVisible();

  await page.reload();
  await expect(chart.getByLabel('Unit')).toHaveValue('day');
  await controls.getByText('Saved views').click();
  await controls.getByRole('button', { name: 'Bugs in weeks', exact: true }).click();
  await expect(chart.getByLabel('Unit')).toHaveValue('week');
  await expect(chart.getByText('Chart filters (1)')).toBeVisible();
  await expect(controls.getByLabel('View name')).toBeHidden();
  await controls.getByText('Saved views').click();
  await controls.getByRole('button', { name: 'Delete Bugs in weeks' }).click();
});
