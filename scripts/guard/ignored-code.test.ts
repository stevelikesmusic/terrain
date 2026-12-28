import { expect, test } from 'vitest';
import { whyIgnored } from './ignored-code.ts';

const vitestTest = "import { expect, test } from 'vitest';\ntest('eats', () => {});";

test.each(['shared/eat_test.ts', 'shared/eat.tests.ts', 'shared/__tests__/eat.ts'])(
  'tests in %s are reported, because no runner looks there',
  (file) => {
    expect(whyIgnored(file, vitestTest)).toBe(
      'tests here never run, and test helpers belong in a testing folder',
    );
  },
);

test.each(['a.ts', 'a.mts', 'a.cts', 'a.jsx'])(
  'switching off type checks in %s is reported',
  (file) => {
    expect(whyIgnored(`client/${file}`, '// @ts-nocheck\nexport const a = 1;')).toBe(
      'it switches off type checks',
    );
  },
);

test.each(['/// @ts-nocheck', '/* first */ // @ts-nocheck', '/* @ts-nocheck */'])(
  'switching off type checks with %s is reported',
  (comment) => {
    expect(whyIgnored('client/a.ts', `${comment}\nexport const a = 1;`)).toBe(
      'it switches off type checks',
    );
  },
);

test('tests in a file that never runs are reported however the library is imported', () => {
  const source = "import * as v from 'vitest';\nv.test('eats', () => {});";
  expect(whyIgnored('shared/eat_test.ts', source)).toBe(
    'tests here never run, and test helpers belong in a testing folder',
  );
});

test('assertion helpers outside a testing folder are reported, because changes to them go unseen', () => {
  expect(whyIgnored('client/fed.ts', "import { expect } from 'vitest';")).toBe(
    'tests here never run, and test helpers belong in a testing folder',
  );
});

test('tests inside a testing folder are reported, because they never run', () => {
  expect(whyIgnored('shared/testing/eat.ts', vitestTest)).toBe(
    'tests here never run, and test helpers belong in a testing folder',
  );
});

test.each([
  ['a test that runs', 'shared/eat.test.ts', vitestTest],
  ['a test helper', 'shared/testing/fed.ts', "import { expect } from 'vitest';"],
  ['a settings file', 'playwright.config.ts', "import { defineConfig } from '@playwright/test';"],
  ['ordinary code', 'shared/eat.ts', 'export const eat = () => 5;'],
])('%s is accepted', (_, file, source) => {
  expect(whyIgnored(file, source)).toBeUndefined();
});

test('the game cannot use code that is only for tests, because its rules are not broken on purpose', () => {
  const source = "import { randomDesign } from '../testing/random-designs.ts';";
  const reason = 'it uses code from a testing folder, which only tests may use';
  expect(whyIgnored('shared/design/save.ts', source)).toBe(reason);
  expect(whyIgnored('client/main.ts', "await import('@terrain/shared/testing/a.ts');")).toBe(
    reason,
  );
  expect(whyIgnored('shared/design/save.test.ts', source)).toBeUndefined();
  expect(whyIgnored('shared/testing/creatures.ts', source)).toBeUndefined();
});
