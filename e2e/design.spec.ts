import { expect, test } from '@playwright/test';
import { META, type ViewId } from '../packages/web/src/views/meta.ts';

test.beforeAll(async ({ request }) => {
  await request.delete('/api/datasets/demo');
  expect((await request.post('/api/demo')).ok()).toBe(true);
});

test.beforeEach(async ({ request }) => {
  await request.put('/api/datasets/demo/settings', { data: {} });
});

test('every entry of the menu has an icon, grouped under headings', async ({ page }) => {
  await page.goto('/');
  const menu = page.getByRole('navigation', { name: 'Charts' });
  for (const id of Object.keys(META) as ViewId[]) {
    await expect(menu.locator(`a[href="#/b/demo/${id}"] svg`), id).toBeVisible();
  }
  for (const group of ['Work in progress', 'Time', 'Delivery', 'Forecast']) {
    await expect(menu.getByText(group, { exact: true })).toBeVisible();
  }
});

test('the dashboard says what needs attention and where the work is', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('finding')).toContainText(/older|stalled|blocked|Nothing/i);
  const stages = page.getByRole('list', { name: 'Work in progress by stage' }).getByRole('button');
  await expect(stages.first()).toBeVisible();
  const counts = await stages.locator('strong').allTextContents();
  const total = await page.getByTestId('wip-total').textContent();
  expect(counts.reduce((sum, n) => sum + Number(n), 0)).toBe(Number(total));

  await stages.filter({ hasNotText: /^0/ }).first().click();
  await expect(page.getByRole('dialog').getByRole('cell', { name: /^DEMO-/ }).first()).toBeVisible();
});

test('the theme can be chosen and is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await background();
  await page.getByLabel('Theme').selectOption('dark');
  expect(await background()).not.toBe(light);
  await page.reload();
  await expect(page.getByLabel('Theme')).toHaveValue('dark');
  expect(await background()).not.toBe(light);
  await page.getByLabel('Theme').selectOption('system');
  expect(await background()).toBe(light);
});

test('on a small screen the menu folds away until asked for', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  const menu = page.getByRole('navigation', { name: 'Charts' });
  await expect(menu).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: META.dashboard.title })).toBeInViewport();
  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('link', { name: /Aging WIP/ }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: META['aging-wip'].title })).toBeVisible();
  // Nothing makes the page scroll sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('the open menu never covers the top bar, however tall the bar gets', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  const name = page.locator('.topbar select option').first();
  await name.evaluate((option) => (option.textContent = 'A board with a very long name, as Jira allows'));
  await page.getByRole('button', { name: 'Menu' }).click();
  const bar = (await page.locator('.topbar').boundingBox())!;
  const first = (await page.getByRole('navigation', { name: 'Charts' }).getByRole('link', { name: /Dashboard/ }).boundingBox())!;
  expect(first.y).toBeGreaterThanOrEqual(bar.y + bar.height);
});

test('when filters leave nothing, one click clears them', async ({ page }) => {
  await page.goto('/#/throughput');
  const controls = page.getByLabel('Controls for all charts');
  await controls.getByText('Filters', { exact: true }).click();
  await controls.getByLabel('Epic').check();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.chart canvas').first()).toBeVisible();
});

test('every workflow stage fits the width of the page', async ({ page }) => {
  await page.goto('/#/settings/stages');
  const stages = page.locator('.stages');
  await expect(stages.locator('.stage').first()).toBeVisible();
  for (const width of [1440, 1100, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const cutOff = await stages.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(cutOff, `at ${width} px`).toBeLessThanOrEqual(0);
  }
});

test('going back closes the list of items', async ({ page }) => {
  await page.goto('/#/throughput');
  await expect(page.getByRole('heading', { level: 1, name: META.throughput.title })).toBeVisible();
  await page.goto('/#/dashboard');
  const stages = page.getByRole('list', { name: 'Work in progress by stage' }).getByRole('button');
  await stages.filter({ hasNotText: /^0/ }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: META.throughput.title })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});
