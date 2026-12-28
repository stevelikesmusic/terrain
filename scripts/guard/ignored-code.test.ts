import { expect, test } from 'vitest';
import { whyIgnored } from './ignored-code.ts';

const vitestTest = "import { expect, test } from 'vitest';\ntest('eats', () => {});";

test.each(['shared/eat_test.ts', 'shared/eat.tests.ts', 'shared/__tests__/eat.ts'])(
  'tests in %s are reported, because no runner looks there',
  (file) => {
    expect(whyIgnored(file, vitestTest)).toBe('its name means its tests never run');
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

test.each([
  ['a test that runs', 'shared/eat.test.ts', vitestTest],
  ['a test helper', 'shared/fed.ts', "import { expect } from 'vitest';"],
  ['ordinary code', 'shared/eat.ts', 'export const eat = () => 5;'],
])('%s is accepted', (_, file, source) => {
  expect(whyIgnored(file, source)).toBeUndefined();
});
