import { expect, test } from '@playwright/test';
import { openAdministratorPage } from '../server/testing/administrator-page.ts';

test('a player is added, let in, noticed, paused and deleted', async ({ page, browser }) => {
  await openAdministratorPage(page);
  // Nobody can find the link again in the address bar.
  await expect(page).toHaveURL(/:\d+\/$/);

  await page.getByRole('button', { name: 'Add a player' }).click();
  await page.getByLabel(/Nickname/).fill('Willow');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByLabel(/What is the device/).fill('blue tablet');
  await page.getByRole('button', { name: 'Make the link' }).click();
  await expect(page.getByRole('img', { name: 'The link as a QR code' })).toBeVisible();
  const link = await page.locator('dialog code').textContent();
  await page.getByRole('button', { name: 'Done' }).click();

  const child = await (await browser.newContext()).newPage();
  await child.goto(link ?? '');
  await child.getByRole('button', { name: 'Yes' }).click();
  await expect(child.getByRole('status')).toHaveText("You're playing as Willow.");

  // The device turns up without anyone pressing anything.
  const willow = page.getByRole('article', { name: 'Willow' });
  await expect(willow.getByRole('listitem')).toContainText('blue tablet', { timeout: 10_000 });
  await expect(willow.getByText('New', { exact: true })).toBeVisible();
  await willow.getByRole('button', { name: 'I know this one' }).click();
  await expect(willow.getByText('New', { exact: true })).toHaveCount(0);

  await willow.getByRole('button', { name: 'Pause' }).click();
  await expect(willow.getByText('Paused', { exact: true })).toBeVisible();
  await child.goto(new URL('/', link ?? '').href);
  await expect(child.getByRole('status')).toHaveText(/ask the grown-up/);

  await willow.getByRole('button', { name: 'Delete…' }).click();
  await expect(page.getByRole('dialog')).toContainText("can't reach copies made outside the game");
  await page.getByLabel(/type their nickname/).fill('Willo');
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByRole('alert')).toContainText('Nothing was deleted');
  await page.getByLabel(/type their nickname/).fill('Willow');
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByRole('status')).toHaveText('Willow is deleted, here and in every backup.');
  await expect(willow).toHaveCount(0);
});

test('reloading keeps the administrator in, and signing out leaves nothing behind', async ({
  page,
}) => {
  await openAdministratorPage(page);
  await page.reload();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('status')).toHaveText('You are signed out.');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('pnpm admin');
  await expect(page.getByRole('button')).toHaveCount(0);
  expect(await page.evaluate('sessionStorage.length + document.cookie.length')).toBe(0);
});
