import type { Page } from '@playwright/test';
import { askForAdministratorLink } from '../commands.ts';

/** Opens the administrator's page with a link from the terminal. */
export async function openAdministratorPage(page: Page) {
  const answer = await askForAdministratorLink(process.env.SMOKE_DATA ?? '');
  if ('problem' in answer) throw new Error(answer.problem);
  await page.goto(answer.link);
}
