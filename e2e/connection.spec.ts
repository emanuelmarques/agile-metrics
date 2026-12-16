import { expect, test } from '@playwright/test';

test('the connection screen names every permission a scoped token needs to read a board', async ({ page }) => {
  await page.goto('/#/settings/connection');
  await expect(page.locator('ol.hint code')).toHaveText([
    'read:jira-work',
    'read:jira-user',
    'read:board-scope:jira-software',
    'read:board-scope.admin:jira-software',
    'read:project:jira',
  ]);
});
