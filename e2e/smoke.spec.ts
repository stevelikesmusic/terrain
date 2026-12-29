import { expect, test } from '@playwright/test';
import { drawn, whereIs } from '../client/testing/see.ts';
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

  // Nobody has a creature until the server lets them in, so seeing it proves that the server answers.
  await expect.poll(() => whereIs(page, 'you'), { timeout: 20_000 }).toBeDefined();

  await page.getByRole('link', { name: 'Shape a creature' }).click();
  await expect(page.getByRole('button', { name: 'Add legs' })).toBeVisible();
  await drawn(page);

  expect(problems).toEqual([]);
});
