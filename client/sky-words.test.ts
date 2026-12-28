import { expect, test } from 'vitest';
import { skyWords } from './sky-words.ts';

test.each([
  ['day', 0, 'The sun is rising.'],
  ['day', 0.5, 'The sun is high.'],
  ['day', 0.95, 'The sun is setting.'],
  ['night', 0.5, 'The stars are out.'],
] as const)('during %s at %d a child reads "%s"', (phase, progress, words) => {
  expect(skyWords({ phase, progress })).toBe(words);
});
