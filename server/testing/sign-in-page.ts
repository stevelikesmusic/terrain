import type { Page } from '@playwright/test';
import { linkFor } from './visit.ts';

let players = 0;

/** Signs this browser in as a new player, by opening a link and pressing the buttons. */
export async function signIn(page: Page) {
  await page.goto(await newLink(`T${process.pid} ${++players}`));
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForURL('/');
}

export const newLink = (nickname: string) => linkFor(process.env.SMOKE_DATA ?? '', nickname);
