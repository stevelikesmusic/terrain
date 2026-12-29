/// <reference lib="dom" />
import { appendFileSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';

/** What the attachment is called that `what-happened.ts` prints when a test fails. */
export const DIARY = 'what happened';
const MARK = '[diary]';

let pages = 0;

/**
 * Writes down what the game does on this page: connections, frame times, what draws it, and lost graphics. It watches
 * from outside, so nothing of this is in the game. Whatever follows a `#` is cut off, since a sign-in link has its secret
 * there.
 */
export async function keepDiary(page: Page, running: TestInfo) {
  const path = running.outputPath(`what-happened-${++pages}.txt`);
  const from = Date.now();
  const write = (text: string) => {
    // Errors can quote an address, and a sign-in link has its secret after the `#`.
    const safe = text.replace(/#[^\s'"`)]+/g, '#…');
    appendFileSync(path, `${((Date.now() - from) / 1000).toFixed(2)} s: ${safe}\n`);
  };
  write('the page opens');
  running.attachments.push({ name: DIARY, path, contentType: 'text/plain' });
  page.on('console', (message) => {
    const text = message.text();
    if (text.startsWith(MARK)) write(text.slice(MARK.length + 1));
    else if (message.type() === 'error') write(`error: ${text}`);
  });
  page.on('pageerror', ({ message }) => write(`error: ${message}`));
  await page.addInitScript(watch, MARK);
}

/** Runs in the page, before the game. */
function watch(mark: string) {
  const note = (text: string) => console.debug(mark, text);

  window.WebSocket = class extends WebSocket {
    constructor(address: string | URL, protocols?: string | string[]) {
      super(address, protocols);
      this.addEventListener('open', () => note('connection open'));
      this.addEventListener('close', ({ code }) => note(`connection closed, ${code}`));
    }
  };

  const { getContext } = HTMLCanvasElement.prototype;
  const known = new WeakSet<object>();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...asked: unknown[]) {
    const context = getContext.apply(this, asked as never) as object | null;
    if (context && !known.has(context) && asked[0] !== '2d') {
      known.add(context);
      note(`draws with ${asked[0]}`);
      this.addEventListener('webglcontextlost', () => note('graphics lost'));
    }
    return context;
  } as never;

  let [since, last, frames, slowest] = [performance.now(), performance.now(), 0, 0];
  const count = (now: number) => {
    frames++;
    slowest = Math.max(slowest, now - last);
    last = now;
    if (now - since >= 1000) {
      const rate = Math.round((frames * 1000) / (now - since));
      note(`${rate} frames a second, slowest ${Math.round(slowest)} ms`);
      [since, frames, slowest] = [now, 0, 0];
    }
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
}
