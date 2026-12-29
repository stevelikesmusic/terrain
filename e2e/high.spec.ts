import { expect, test } from '@playwright/test';
import { isPlainShape } from '../client/testing/see.ts';
import { letPlantsArrive, letTheGameChoose, signIn } from '../server/testing/sign-in-page.ts';

// The other tests draw Low. This one shows that what only High draws still works. How it looks is for people to judge.
test.use({ viewport: { width: 800, height: 400 } });

test('High draws the valley with its plants and a body, and nothing goes wrong', async ({
  page,
}, running) => {
  // Without a graphics card, High takes long to get ready and to draw.
  running.setTimeout(180_000);
  const patient = { timeout: 90_000 };
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await signIn(page, running);
  await letTheGameChoose(page);
  await letPlantsArrive(page);

  await page.goto('/?body=four&fps');
  await expect(page.getByLabel('Frame rate')).toHaveText(/High/, patient);
  await page.locator('canvas[data-planted]').waitFor(patient);
  await page.locator('canvas[data-textured]').waitFor(patient);
  await expect.poll(() => isPlainShape(page), patient).toBe(false);
  // A part that cannot be drawn shows up with the first frame that has it.
  await page.waitForTimeout(2000);
  expect(problems).toEqual([]);
});
