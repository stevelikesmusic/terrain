import type { Page } from '@playwright/test';
import { linkFor } from './visit.ts';

let players = 0;

/** Signs this browser in as a new player, by opening a link and pressing the buttons. */
export async function signIn(page: Page) {
  await openWithLink(page, await newLink(`T${process.pid} ${++players}`));
}

/** Opens the game with this link, as a child does. */
export async function openWithLink(page: Page, link: string) {
  await page.goto(link);
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForURL((url) => url.pathname === '/');
}

export const newLink = (nickname: string) => linkFor(process.env.SMOKE_DATA ?? '', nickname);
