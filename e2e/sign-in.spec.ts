import { expect, test } from '@playwright/test';
import { drawLow, newLink } from '../server/testing/sign-in-page.ts';

test('a stranger sees only how to get in, whatever they open', async ({ page }) => {
  const received: string[] = [];
  page.on('response', (response) => received.push(new URL(response.url()).pathname));
  for (const path of ['/', '/index.html', '/anything']) {
    await page.goto(path);
    await expect(page.getByRole('status')).toHaveText(/ask the grown-up who runs Terrain/);
    await expect(page.getByRole('button')).toHaveCount(0);
  }
  expect(received).toEqual(['/', '/index.html', '/anything']);
});

test('a link asks first, says who is playing only afterwards, and stays signed in', async ({
  page,
}) => {
  const link = await newLink('Fern');
  await drawLow(page);
  await page.goto(link);
  await expect(page.getByRole('status')).toHaveText('Play on this device?');
  expect(await page.content()).not.toContain('Fern');
  // Nobody can find the link again in the address bar.
  expect(new URL(page.url()).hash).toBe('');

  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('status')).toHaveText("You're playing as Fern.");
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Look at the sky' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Look at the sky' })).toBeVisible();
  // No script on the page can read the cookie and pass it on.
  expect(await page.evaluate('document.cookie')).toBe('');
});

test('a link that was used before says so, and lets nobody in', async ({ page, browser }) => {
  const link = await newLink('Moss');
  await page.goto(link);
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('status')).toHaveText("You're playing as Moss.");

  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await other.getByRole('button', { name: 'Yes' }).click();
  await expect(other.getByRole('status')).toHaveText(/no longer works/);
  expect(await other.content()).not.toContain('Moss');
  await other.goto(new URL('/', link).href);
  await expect(other.getByRole('status')).toHaveText(/ask the grown-up/);
});

test('a link that fails because of trouble on the server can be tried again', async ({ page }) => {
  await page.goto(await newLink('Reed'));
  await page.route('/sign-in', (route) => route.fulfill({ status: 500 }), { times: 1 });
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('status')).toHaveText('That did not work just now. Try again later.');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('status')).toHaveText("You're playing as Reed.");
});
