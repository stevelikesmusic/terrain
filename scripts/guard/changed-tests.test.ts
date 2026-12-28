import { describe, expect, test } from 'vitest';
import { findChangedTests } from './changed-tests.ts';

const original = `
import { expect, test } from 'vitest';
import { eat } from './eat.ts';

const hungry = { hunger: 10 };

test('eating lowers hunger', () => {
  expect(eat(hungry)).toBe(5);
});

test.each([
  ['moss', 1],
  ['fruit', 2],
])('%s fills a creature', (food, amount) => {
  expect(eat(food)).toBe(amount);
});
`;

const changesTo = (after: string) =>
  findChangedTests([{ file: 'eat.test.ts', before: original, after }]).map(({ title }) => title);

describe('tests that a pull request must explain', () => {
  test('a changed expectation', () => {
    expect(changesTo(original.replace('toBe(5)', 'toBe(6)'))).toEqual(['eating lowers hunger']);
  });

  test('a deleted test', () => {
    const start = original.indexOf("test('eating");
    const end = original.indexOf('test.each');
    expect(changesTo(original.slice(0, start) + original.slice(end))).toEqual([
      'eating lowers hunger',
    ]);
  });

  test('every test in a deleted file', () => {
    const changes = findChangedTests([{ file: 'eat.test.ts', before: original, after: undefined }]);
    expect(changes.map(({ title }) => title)).toEqual([
      'eating lowers hunger',
      '%s fills a creature',
    ]);
  });

  test('a case removed from a table of cases', () => {
    expect(changesTo(original.replace("  ['moss', 1],\n", ''))).toEqual(['%s fills a creature']);
  });

  test('a test switched off by skipping it or the group around it', () => {
    expect(changesTo(original.replace("test('eating", "test.skip('eating"))).toEqual([
      'eating lowers hunger',
    ]);
    const group =
      "describe('food', () => { test('is eaten', () => { expect(eat()).toBe(1); }); });";
    const changes = findChangedTests([
      { file: 'a.test.ts', before: group, after: group.replace('describe(', 'describe.skip(') },
    ]);
    expect(changes.map(({ title }) => title)).toEqual(['is eaten']);
  });

  test('shared values and imports that existing tests rely on', () => {
    expect(changesTo(original.replace('hunger: 10', 'hunger: 5'))).toEqual([
      'setup in eat.test.ts',
    ]);
    expect(changesTo(original.replace("'./eat.ts'", "'./fake-eat.ts'"))).toEqual([
      'setup in eat.test.ts',
    ]);
  });

  test('a mock or hook added around existing tests', () => {
    expect(changesTo(`${original}\nvi.mock('./eat.ts');`)).toEqual(['setup in eat.test.ts']);
    expect(changesTo(`${original}\nbeforeEach(() => { hungry.hunger = 5; });`)).toEqual([
      'setup in eat.test.ts',
    ]);
  });
});

describe('edits that need no explanation', () => {
  test('new tests, with the imports and values they need', () => {
    const after = `${original
      .replace('{ expect, test }', '{ describe, expect, test }')
      .replace('{ eat }', '{ drink, eat }')}
      const thirsty = { thirst: 10 };
      describe('drinking', () => {
        beforeEach(() => { thirsty.thirst = 10; });
        test('lowers thirst', () => { expect(drink(thirsty)).toBe(5); });
      });`;
    expect(changesTo(after)).toEqual([]);
  });

  test('a new case in a table of cases', () => {
    expect(changesTo(original.replace("['fruit', 2],", "['fruit', 2],\n  ['fish', 3],"))).toEqual(
      [],
    );
  });

  test('formatting and comments', () => {
    const after = original
      .replace(
        "test('eating lowers hunger', () => {",
        '// Rule 1\ntest("eating lowers hunger",()=>{',
      )
      .replace('toBe(5);', 'toBe(\n5,\n)');
    expect(changesTo(after)).toEqual([]);
  });

  test('moving a file without touching its tests', () => {
    const changes = findChangedTests([
      { file: 'eat.test.ts', before: original, after: undefined },
      { file: 'food/eat.test.ts', before: undefined, after: original },
    ]);
    expect(changes).toEqual([]);
  });
});
