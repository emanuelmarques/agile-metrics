import { expect, test, type Page } from '@playwright/test';

// The people of the sample data, in the order the page must list them.
const NAMES = ['Alex', 'Casey', 'Jordan', 'Riley', 'Sam'];

test.beforeAll(async ({ request }) => {
  await request.delete('/api/datasets/demo');
  expect((await request.post('/api/demo')).ok()).toBe(true);
});

test.beforeEach(async ({ request }) => {
  await request.put('/api/datasets/demo/settings', { data: {} });
});

const people = (page: Page) => page.getByRole('table', { name: 'People' });
const row = (page: Page, name: string) => people(page).getByRole('row', { name: new RegExp(`^${name} `) });

test('the menu leads to one row per person, listed by name, adding up to the work in progress', async ({ page }) => {
  await page.goto('/#/b/demo/dashboard');
  const inProgress = Number(await page.getByTestId('wip-total').textContent());

  await page.getByRole('navigation', { name: 'Charts' }).getByRole('link', { name: /People/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
  await expect(people(page).locator('tbody td:first-child')).toHaveText(NAMES);
  const counts = await people(page).locator('tbody td:nth-child(2)').allTextContents();
  expect(counts.reduce((sum, n) => sum + Number(n), 0)).toBe(inProgress);
  await expect(page.locator('p.hint', { hasText: 'assigned to now' })).toBeVisible();
});

test('a person opens on an address of their own, with their items', async ({ page }) => {
  await page.goto('/#/b/demo/people');
  const inProgress = Number(await row(page, 'Alex').locator('td').nth(1).textContent());
  const finished = Number(await row(page, 'Alex').locator('td').nth(3).textContent());

  await row(page, 'Alex').getByRole('link', { name: 'Alex' }).click();
  await expect(page).toHaveURL(/#\/b\/demo\/people\/Alex$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Alex' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'In progress' }).locator('tbody tr')).toHaveCount(inProgress);
  await expect(page.getByRole('table', { name: 'Finished in this period' }).locator('tbody tr')).toHaveCount(finished);
  await expect(page.getByRole('navigation', { name: 'Charts' }).getByRole('link', { name: /People/ })).toHaveAttribute('aria-current', 'page');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Alex' })).toBeVisible();
  await page.getByRole('link', { name: 'All people' }).click();
  await expect(people(page)).toBeVisible();
});

test('every chart can be seen for one person, and everyone brought back', async ({ page }) => {
  await page.goto('/#/b/demo/people/Alex');
  const open = page.getByRole('table', { name: 'In progress' }).locator('tbody tr');
  await expect(open.first()).toBeVisible();
  const inProgress = await open.count();
  await page.getByRole('button', { name: 'See every chart for Alex' }).click();
  await expect(page).toHaveURL(/#\/b\/demo\/dashboard$/);
  await expect(page.getByTestId('wip-total')).toHaveText(String(inProgress));
  await expect(page.getByLabel('Controls for all charts').getByText('Filters (1)')).toBeVisible();

  await page.getByRole('navigation', { name: 'Charts' }).getByRole('link', { name: /People/ }).click();
  await expect(people(page).locator('tbody td:first-child')).toHaveText(['Alex']);
  await page.getByRole('button', { name: 'Show everyone' }).click();
  await expect(people(page).locator('tbody td:first-child')).toHaveText(NAMES);
});

test('a name that has nothing in the period says so', async ({ page }) => {
  await page.goto('/#/b/demo/people/Nobody%20Here');
  await expect(page.locator('p.empty')).toHaveText('Nothing in progress or finished in this period for Nobody Here.');
});

test('the list fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/#/b/demo/people');
  await expect(people(page)).toBeVisible();
  const overflow = await page.locator('.table-scroll').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
