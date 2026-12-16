import { expect, test, type Page } from '@playwright/test';
import { META, type ViewId } from '../packages/web/src/views/meta.ts';

const CHARTS: ViewId[] = ['aging-wip', 'work-item-age', 'cycle-time-scatterplot', 'throughput', 'wip', 'cfd'];

test.beforeAll(async ({ request }) => {
  expect((await request.post('/api/demo')).ok()).toBe(true);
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
  await expect(page).toHaveURL(/#\/throughput$/);
  await expect(controls.getByLabel('Period')).toHaveValue('last30');
  await controls.getByRole('button', { name: 'Delete Recent delivery' }).click();
});
