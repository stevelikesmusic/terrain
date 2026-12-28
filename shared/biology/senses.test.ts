import { describe, expect, test } from 'vitest';
import type { Design, Part, PartType } from '../design/format.ts';
import { PARTS } from '../design/limits.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { strider, trundler } from '../testing/examples.ts';
import { type SensesTuning, sensesOf } from './senses.ts';

const senses = (design: Design) => sensesOf(design, tuning);
const sized = (design: Design, type: PartType, length: number) =>
  change(design, (d) => {
    for (const part of d.parts) if (part.type === type) part.length = length;
  });

describe('eyes', () => {
  test('bigger eyes see further, and keep more of their sight at night', () => {
    const [small, big] = [senses(sized(strider, 'eye', 20)), senses(sized(strider, 'eye', 140))];
    expect(big.sight).toBeGreaterThan(small.sight);
    expect(big.nightSight / big.sight).toBeGreaterThan(small.nightSight / small.sight);
  });

  test('two eyes see further than one', () => {
    const oneEyed = change(strider, (d) => {
      for (const eye of partsOf(d, 'eye')) eye.mirrored = false;
    });
    expect(senses(strider).sight).toBeGreaterThan(senses(oneEyed).sight);
  });

  test('a tiny second eye or ear adds far less than a big one', () => {
    const lopsided = (design: Design, type: 'eye' | 'ear') =>
      change(design, (d) => {
        const [part] = partsOf(d, type);
        if (!part) return;
        part.mirrored = false;
        d.parts.push({ ...part, id: 90, length: PARTS[type].length.min });
      });
    expect(senses(lopsided(strider, 'eye')).sight).toBeLessThan(senses(strider).sight);
    expect(senses(lopsided(trundler, 'ear')).hearing).toBeLessThan(senses(trundler).hearing);
  });

  test('night sight is never better than day sight', () => {
    const { sight, nightSight } = senses(sized(strider, 'eye', PARTS.eye.length.max));
    expect(nightSight).toBeLessThanOrEqual(sight);
  });
});

describe('ears', () => {
  test('bigger ears hear further', () => {
    expect(senses(sized(trundler, 'ear', 400)).hearing).toBeGreaterThan(senses(trundler).hearing);
  });

  test('a creature with no ears still hears something, but less', () => {
    const earless = senses(withoutParts(trundler, 'ear'));
    expect(earless.hearing).toBeGreaterThan(0);
    expect(earless.hearing).toBeLessThan(senses(trundler).hearing);
  });
});

test('a longer snout smells further', () => {
  expect(senses(sized(strider, 'mouth', 300)).scent).toBeGreaterThan(senses(strider).scent);
});

test('the style of an eye, ear or mouth is only looks', () => {
  const restyled = change(trundler, (d) => {
    for (const part of d.parts) {
      if (part.type === 'eye') part.style = 'slit';
      if (part.type === 'ear') part.style = 'pointed';
      if (part.type === 'mouth') part.style = 'beak';
    }
  });
  expect(senses(restyled)).toEqual(senses(trundler));
});

/** Round numbers that are not the game's, so that each answer can be worked out by hand. */
describe('senses worked out by hand', () => {
  const simple: SensesTuning = {
    senses: {
      leastSight: 10,
      eyeSight: 90,
      leastNight: 0.2,
      leastHearing: 5,
      earHearing: 60,
      leastScent: 3,
      snoutScent: 40,
    },
  };
  const eye = (length: number, mirrored: boolean) =>
    ({ ...partsOf(strider, 'eye')[0], length, mirrored }) as Part;
  const at = (...parts: Part[]) => sensesOf({ ...strider, parts }, simple);
  const longest = (type: PartType) => PARTS[type].length.max;

  test('a pair of the biggest eyes adds two thirds of the eye sight', () => {
    expect(at(eye(longest('eye'), true)).sight).toBeCloseTo(10 + 60, 5);
    expect(at(eye(longest('eye'), false)).sight).toBeCloseTo(10 + 45, 5);
    expect(at(eye(longest('eye') / 2, true)).sight).toBeCloseTo(10 + 45, 5);
  });

  test('at night keeps a fifth of it, and more for bigger eyes', () => {
    expect(at(eye(longest('eye'), true)).nightSight).toBeCloseTo(70, 5);
    expect(at(eye(longest('eye') / 2, true)).nightSight).toBeCloseTo(55 * 0.6, 5);
  });

  test('a pair of the biggest ears and the longest snout', () => {
    const ear = { ...partsOf(trundler, 'ear')[0], length: longest('ear') } as Part;
    expect(at(ear).hearing).toBeCloseTo(5 + 40, 5);
    const mouth = { ...partsOf(strider, 'mouth')[0], length: longest('mouth') } as Part;
    expect(at(mouth).scent).toBeCloseTo(3 + 40, 5);
    expect(at().scent).toBe(3);
  });
});
