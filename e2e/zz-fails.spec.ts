import { expect, test } from '@playwright/test';
import { drawn } from '../client/testing/see.ts';
import { signIn } from '../server/testing/sign-in-page.ts';

test('TEMPORARY: fails, to see what is kept', async ({ page }, running) => {
  await signIn(page, running);
  await page.goto('/');
  await drawn(page);
  expect(1).toBe(2);
});
