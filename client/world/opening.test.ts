import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

/*
 * Opening the game gets the trunks ready and then builds the picture. A browser gives up its fast code for the water
 * when objects shaped like the ponds are made with other kinds of numbers, and then the whole page stands still.
 */

const script = fileURLToPath(new URL('../testing/water-time.ts', import.meta.url));
const milliseconds = (...args: string[]) =>
  Number(execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }));

test('getting the trunks ready leaves the water as quick to build', () => {
  // It takes three times as long when the fast code is lost.
  expect(milliseconds('ready')).toBeLessThan(2 * milliseconds());
}, 60_000);
