import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { nearestValid } from '../design/nearest.ts';
import { randomDesign } from '../testing/random-designs.ts';
import { starter } from '../design/starter.ts';
import { change } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { mouthTop } from './mouth-top.ts';

const legs = (design: typeof strider, millimetres: number) =>
  change(design, ({ parts }) => {
    for (const part of parts) if (part.type === 'leg') part.length = millimetres;
  });

describe('how high a mouth gets', () => {
  // Close to where the drawn creature has its nose with its head right up.
  test.each([
    ['the first creature', starter, 0.928],
    ['one on two legs', strider, 1.518],
    ['one on six short legs', trundler, 0.62],
    ['one without legs', ribbon, 0.138],
    ['one on long legs', legs(strider, 1500), 2.205],
  ])('%s', (_, design, metres) => {
    expect(mouthTop(design)).toBeCloseTo(metres, 3);
  });

  test('without legs, is no higher for a back that is only flatter', () => {
    const flat = change(ribbon, ({ spine }) => {
      for (const segment of spine) segment.depth = 60;
    });
    expect(mouthTop(flat)).toBeCloseTo(0.113, 3);
    expect(mouthTop(flat)).toBeLessThan(mouthTop(ribbon));
  });

  test('is not changed by arms that hang ahead of the legs it stands on', () => {
    const withArms = change(strider, ({ parts }) => {
      const leg = parts.find((part) => part.type === 'leg');
      if (leg?.type === 'leg') parts.push({ ...leg, id: 30, along: 75, length: 120, width: 40 });
    });
    expect(mouthTop(withArms)).toBeCloseTo(mouthTop(strider), 3);
  });

  // The server asks this of every body as its player joins.
  test.each([45, -45])('has an answer for a back curled by %d degrees at every joint', (bend) => {
    for (const design of [strider, ribbon]) {
      const { design: curled } = nearestValid(
        change(design, ({ spine }) => {
          for (const segment of spine) segment.bend = bend;
        }),
      );
      expect(mouthTop(curled)).toBeGreaterThan(-10);
    }
  });

  // Two short segments and legs only at the rump: it rears so steeply that its neck ends up behind its rump.
  test('has an answer for a body that rears back over its own legs', () => {
    const rearing = change(strider, (draft) => {
      draft.spine = [
        { length: 239, width: 341, depth: 109, bend: 43, hardness: 39 },
        { length: 241, width: 253, depth: 146, bend: -29, hardness: 1 },
      ];
      // biome-ignore format: one part per line reads as a table
      draft.parts = [
        { id: 1, type: 'head', style: 'round', on: 'spine', along: 0, around: 1, mirrored: false, length: 296, width: 388, hardness: 0 },
        { id: 4, type: 'leg', style: 'plain', on: 'spine', along: 0, around: 65, mirrored: true, length: 350, width: 30, hardness: 0, knee: 30 },
        { id: 5, type: 'foot', style: 'paw', on: 4, along: 0, around: 1, mirrored: false, length: 124, width: 124, hardness: 0 },
        { id: 6, type: 'leg', style: 'plain', on: 'spine', along: 25, around: 60, mirrored: true, length: 100, width: 30, hardness: 0, knee: 30 },
      ];
    });
    expect(Number.isFinite(mouthTop(rearing))).toBe(true);
  });

  test('has an answer for any body the builder allows', async () => {
    await fc.assert(
      fc.property(randomDesign, (design) => {
        expect(Number.isFinite(mouthTop(design))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  test('is higher on longer legs', () => {
    expect(mouthTop(legs(strider, 1500))).toBeGreaterThan(mouthTop(strider) + 0.5);
  });
});
