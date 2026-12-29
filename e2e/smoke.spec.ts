import { expect, test } from '@playwright/test';
import { signIn } from '../server/testing/sign-in-page.ts';

test.beforeEach(({ page }, running) => signIn(page, running));

test('the game opens and answers a press without errors', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Terrain' })).toBeVisible();

  await page.getByRole('button', { name: 'Look at the sky' }).click();
  await expect(page.getByRole('status')).toHaveText('The sun is rising.');

  expect(problems).toEqual([]);
});
