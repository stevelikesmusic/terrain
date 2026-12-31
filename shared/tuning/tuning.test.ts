import { describe, expect, test } from 'vitest';
import file from './tuning.json' with { type: 'json' };
import { readSettings, readTuning } from './tuning.ts';

/** The rules are tested on a list of their own, so adding a setting to the game changes no test here. */
const expected = { sky: ['dayLightSeconds', 'nightSeconds'] };
const day = { value: 480, min: 60, max: 3600, about: 'Seconds of daylight.' };
const night = { value: 240, min: 30, max: 1800, about: 'Seconds of night.' };

/** What the person who edited the file is told. */
function problemsWith(settings: unknown): string[] {
  const read = readSettings(JSON.stringify(settings), expected);
  return read.ok ? [] : read.problems;
}

describe('the tuning file', () => {
  test('the one the game ships with is valid', () => {
    expect(readTuning(JSON.stringify(file))).toMatchObject({ ok: true });
  });

  test('gives the game each number by group and name', () => {
    const text = JSON.stringify({ sky: { dayLightSeconds: day, nightSeconds: night } });
    expect(readSettings(text, expected)).toEqual({
      ok: true,
      tuning: { sky: { dayLightSeconds: 480, nightSeconds: 240 } },
    });
  });

  test.each([60, 3600, 90.5])('%d is allowed when the range is 60 to 3600', (value) => {
    const sky = { dayLightSeconds: { ...day, value }, nightSeconds: night };
    expect(problemsWith({ sky })).toEqual([]);
  });

  test.each([59, 3601, -480])('%d is refused when the range is 60 to 3600', (value) => {
    const sky = { dayLightSeconds: { ...day, value }, nightSeconds: night };
    expect(problemsWith({ sky })).toEqual([
      `sky.dayLightSeconds is ${value}, but must be from 60 to 3600.`,
    ]);
  });

  test.each<[string, unknown, string]>([
    [
      'a number in quotes',
      { ...day, value: '480' },
      'sky.dayLightSeconds needs a number as its "value".',
    ],
    ['no range', { value: 480, about: 'x' }, 'sky.dayLightSeconds needs a number as its "min".'],
    [
      'a range with no top',
      { ...day, max: null },
      'sky.dayLightSeconds needs a number as its "max".',
    ],
    [
      'no description',
      { ...day, about: ' ' },
      'sky.dayLightSeconds needs an "about" that says what it does.',
    ],
    ['a bare number', 480, 'sky.dayLightSeconds needs a "value", "min", "max" and "about".'],
  ])('%s is refused', (_, dayLightSeconds, problem) => {
    expect(problemsWith({ sky: { dayLightSeconds, nightSeconds: night } })).toEqual([problem]);
  });

  test('a misspelled name is reported both as unknown and as missing', () => {
    expect(problemsWith({ sky: { daylightSeconds: day, nightSeconds: night } })).toEqual([
      'sky.dayLightSeconds is missing.',
      'sky.daylightSeconds is not a setting the game knows. Check the spelling.',
    ]);
  });

  test('a missing group and an unknown group are both reported', () => {
    expect(problemsWith({ skies: {} })).toEqual([
      'sky is missing.',
      'skies is not a setting the game knows. Check the spelling.',
    ]);
  });

  test('a group with nothing in it is reported as missing', () => {
    expect(problemsWith({ sky: null })).toEqual(['sky is missing.']);
  });

  test('an explanation that is not text is refused', () => {
    const sky = { dayLightSeconds: { ...day, about: 480 }, nightSeconds: night };
    expect(problemsWith({ sky })).toEqual([
      'sky.dayLightSeconds needs an "about" that says what it does.',
    ]);
  });

  test('every mistake is reported at once, so the file is fixed in one go', () => {
    const sky = { dayLightSeconds: { ...day, value: 1 }, nightSeconds: { ...night, value: 1 } };
    expect(problemsWith({ sky })).toHaveLength(2);
  });

  test.each(['{ "sky": ', '[]', 'null', '7'])('%s is not a tuning file at all', (text) => {
    const read = readSettings(text, expected);
    expect(read.ok ? [] : read.problems).toEqual([
      'The tuning file cannot be read. Look for a missing comma, quote or bracket.',
    ]);
  });
});
