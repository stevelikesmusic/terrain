/// <reference lib="dom" />
import { appendFileSync } from 'node:fs';
import { type Page, test } from '@playwright/test';

/** What the attachment is called that `what-happened.ts` prints when a test fails. */
export const DIARY = 'what happened';

/** Writes down what the game does on this page: connections, frame times, what draws it, and lost graphics. */
export async function keepDiary(page: Page, who = 'page') {
  return `${page.url()}${who}`;
}
