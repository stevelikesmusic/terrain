import { type Age, ageAt } from '@terrain/shared/biology/age.ts';
import type { Design, PartType } from '@terrain/shared/design/format.ts';
import { spineLength } from '@terrain/shared/design/rules.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf, tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import { atAge } from './at-age.ts';
import { boundsOf } from './bounds.ts';
import { quickStanding, type StandingBody } from './standing.ts';
import { standingAtAge } from './standing-at-age.ts';

const { babyMinutes, youngMinutes, elderFrom } = tuning.age;
const grownAt = babyMinutes + youngMinutes;
const age = (minutes: number, lived = 0) => ageAt(minutes, lived, tuning);
const hatched = age(0);
const adult = age(grownAt, 0.5);
/** The four stages, and one age between each two. */
const AGES: [string, Age][] = [
  ['a baby', hatched],
  ['a baby that is nearly young', age(babyMinutes * 0.9)],
  ['young', age(babyMinutes + youngMinutes / 2)],
  ['nearly grown', age(grownAt * 0.95)],
  ['an adult', adult],
  ['an adult that is getting old', age(grownAt * 4, (1 + elderFrom) / 2)],
  ['an elder', age(grownAt * 5, 1)],
];

const tall = change(starter, (d) => {
  for (const leg of partsOf(d, 'leg')) leg.length = 950;
});
const horned = change(starter, (d) => {
  d.parts.push({
    ...{ id: 90, type: 'horn', style: 'curved', on: 1, along: 30, around: 40, mirrored: true },
    ...{ length: 300, width: 60, hardness: 80, sharpness: 50 },
  });
});
const BODIES: [string, Design][] = [
  ['the first creature', starter],
  ['one with two legs and a long neck', strider],
  ['one with six legs', trundler],
  ['one without legs', ribbon],
  ['a tall one', tall],
  ['one with horns', horned],
];

const sizeOf = (design: Design, type: PartType, side: 'length' | 'width') =>
  design.parts.find((part) => part.type === type)?.[side] ?? Number.NaN;

test.each(BODIES)('as an adult, %s is exactly as the player made it', (_, design) => {
  expect(atAge(design, adult)).toEqual(design);
});

describe.each(BODIES)('as a baby, %s', (_, design) => {
  const before = structuredClone(design);
  const baby = atAge(design, hatched);
  /** How big a part is, as a share of what it would be if a baby were just a small adult. */
  const share = (type: PartType, side: 'length' | 'width' = 'length') =>
    sizeOf(baby, type, side) / sizeOf(design, type, side) / hatched.size;

  test('has a bigger head and bigger eyes for its size, and a shorter snout', () => {
    expect(share('head', 'width')).toBeGreaterThan(1.2);
    // Its eyes are bigger for its head, too.
    expect(share('eye')).toBeGreaterThan(share('head', 'width') * 1.1);
    expect(share('mouth')).toBeLessThan(share('head', 'width') * 0.8);
  });

  test('has a shorter tail and shorter legs, with thicker feet', () => {
    if (partsOf(design, 'tail').length > 0) expect(share('tail')).toBeLessThan(0.9);
    if (partsOf(design, 'leg').length === 0) return;
    expect(share('leg')).toBeLessThan(0.95);
    expect(share('leg', 'width')).toBeGreaterThan(1);
    expect(share('foot', 'width')).toBeGreaterThan(1.1);
  });

  test('leaves the design itself as it was', () => {
    expect(design).toEqual(before);
  });
});

test('a baby has a shorter neck, and its legs stay where they were on its back', () => {
  const baby = atAge(strider, hatched);
  const long = (design: Design, from: number, to: number) =>
    spineLength(design.spine.slice(from, to));
  // Its last two segments are its neck.
  const neck = long(baby, 3, 5) / long(strider, 3, 5) / hatched.size;
  const back = long(baby, 0, 2) / long(strider, 0, 2) / hatched.size;
  expect(neck).toBeLessThan(back * 0.9);
  const legAt = (design: Design) =>
    ((partsOf(design, 'leg')[0]?.along ?? 0) / 100) * spineLength(design.spine);
  expect(legAt(baby) / hatched.size).toBeCloseTo(legAt(strider), 0);
});

test('horns of a baby are only buds', () => {
  const horn = sizeOf(atAge(horned, hatched), 'horn', 'length');
  expect(horn / hatched.size).toBeLessThan(300 * 0.25);
  expect(horn).toBeGreaterThan(0);
});

/** The legs that it stands on. */
const standsOn = ({ legs }: StandingBody) =>
  legs.filter(({ onGround }) => onGround).map(({ id, side }) => `${id} ${side}`);

describe.each(BODIES)('%s', (_, design) => {
  const grown = quickStanding(design);

  test.each(AGES)('stands as it does when it is grown, as %s', (_, now) => {
    const body = standingAtAge(design, now);
    expect(body.carriedBy).toBe(grown.carriedBy);
    expect(standsOn(body)).toEqual(standsOn(grown));
    for (const { from, to, fromRadius, toRadius, tall } of body.volumes) {
      expect(from.y - fromRadius * tall).toBeGreaterThan(-0.002);
      expect(to.y - toRadius * tall).toBeGreaterThan(-0.002);
    }
    if (body.carriedBy === 'belly') return;
    const feet = body.legs.filter(({ onGround }) => onGround).map(({ ankle }) => ankle.z);
    // Or it would seem to fall over.
    expect(body.weightAt.z).toBeGreaterThan(Math.min(...feet) - 0.01);
    expect(body.weightAt.z).toBeLessThan(Math.max(...feet) + 0.01);
  });

  test('grows a little each moment, without jumps', () => {
    let last: ReturnType<typeof boundsOf> | undefined;
    for (let share = 0; share <= 1.0001; share += 0.01) {
      const now = boundsOf(standingAtAge(design, age(share * grownAt)).volumes);
      if (last)
        for (const side of ['back', 'front', 'side', 'top'] as const)
          expect(Math.abs(now[side] - last[side]), `${side} at ${share}`).toBeLessThan(0.05);
      last = now;
    }
  });
});
