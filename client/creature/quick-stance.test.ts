import type { Design } from '@terrain/shared/design/format.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { quickStanding, standing } from './standing.ts';

const pieces = (design: Design, stand: typeof standing) =>
  stand(design).volumes.map(({ of, limb, fromRadius, toRadius, tall }) => ({
    ...{ of, limb, fromRadius, toRadius, tall },
  }));

test('a body stands on the same legs while it is being shaped as when it is finished', async () => {
  const same = (design: Design) => {
    const [quick, full] = [quickStanding(design), standing(design)];
    expect(quick.carriedBy).toBe(full.carriedBy);
    expect(quick.legs.map(({ id, onGround }) => [id, onGround])).toEqual(
      full.legs.map(({ id, onGround }) => [id, onGround]),
    );
  };
  await fc.assert(fc.property(randomDesign, same), randomRuns(60));
});

test.each([
  ['two legs', strider],
  ['six legs', trundler],
  ['no legs', ribbon],
])('only the pose changes when a body with %s settles, not its pieces', (_, design) => {
  expect(pieces(design, quickStanding)).toEqual(pieces(design, standing));
});
