import type { Page, TestInfo } from '@playwright/test';
import { keepDiary } from '../../client/testing/diary.ts';
import { linkFor } from './visit.ts';

let players = 0;

/** Signs this browser in as a new player, by opening a link and pressing the buttons. */
export async function signIn(page: Page, running: TestInfo) {
  await openWithLink(page, await newLink(`T${process.pid} ${++players}`), running);
}

/** Opens the game with this link, as a child does. */
export async function openWithLink(page: Page, link: string, running: TestInfo) {
  await keepDiary(page, running);
  await page.goto(link);
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForURL((url) => url.pathname === '/');
}

export const newLink = (nickname: string) => linkFor(process.env.SMOKE_DATA ?? '', nickname);
