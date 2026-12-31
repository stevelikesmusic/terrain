import type { Design } from '@terrain/shared/design/format.ts';
import { spineLength } from '@terrain/shared/design/rules.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { stanceOf } from '@terrain/shared/movement/stance.ts';
import { partsOf } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import {
  addLegs,
  fatten,
  lengthenLegs,
  paint,
  reachAgain,
  removeLegs,
  resize,
  type Size,
  slideLegs,
  stretch,
  withHead,
} from './shaping.ts';
import { starter } from '@terrain/shared/design/starter.ts';

const legs = (design: Design) => partsOf(design, 'leg');
const leg = (design: Design, id: number) => legs(design).find((one) => one.id === id);
const [hind, front] = legs(starter).map(({ id }) => id) as [number, number];
const widths = ({ spine }: Design) => spine.map(({ width }) => width);
const standsOn = (design: Design) => {
  const stance = stanceOf(design);
  return stance.carriedBy === 'legs' ? stance.legs.toSorted() : [];
};

test('the creature that everyone starts with is valid and stands on all its legs', () => {
  expect(loadDesign(saveDesign(starter))).toEqual({ ok: true, design: starter });
  expect(standsOn(starter)).toEqual([hind, front]);
});

describe('stretching', () => {
  test('makes the body longer by as much as it was pulled, and leaves its width alone', () => {
    const { design, stopped } = stretch(starter, 300);
    expect(spineLength(design.spine)).toBeCloseTo(spineLength(starter.spine) + 300, -1);
    expect(widths(design)).toEqual(widths(starter));
    expect(stopped).toBeUndefined();
  });

  test.each([
    [100_000, 4000, 'longest'],
    // Eight segments of the shortest length there is.
    [-100_000, 320, 'shortest'],
  ])('by %d mm stops at %d mm, and says so', (by, length, why) => {
    const { design, stopped } = stretch(removeLegs(removeLegs(starter, hind), front), by);
    expect(spineLength(design.spine)).toBeCloseTo(length, -2);
    expect(stopped).toBe(why);
  });
});

describe('fattening', () => {
  test('changes the spot that was pulled the most, its neighbors less, and the far end hardly', () => {
    const { design } = fatten(starter, 0.95, 120);
    const more = widths(design).map((width, i) => width - (widths(starter)[i] ?? 0));
    expect(Math.max(...more)).toBe(more.at(-1));
    expect(more.at(-1)).toBeGreaterThan(90);
    expect(more.at(-2)).toBeGreaterThan(20);
    expect(more[0]).toBeLessThan(5);
  });

  test('stops at the widest and the thinnest, and says so', () => {
    expect(fatten(starter, 0.5, 50_000).stopped).toBe('widest');
    expect(fatten(starter, 0.5, -50_000).stopped).toBe('thinnest');
  });
});

describe('the head and the tail', () => {
  const sizeOf = (design: Design, [type, field]: Size) => partsOf(design, type)[0]?.[field] ?? 0;
  const SIZES: Size[] = [
    ['head', 'length'],
    ['head', 'width'],
    ['tail', 'length'],
    ['tail', 'width'],
  ];

  test.each(SIZES)('%s %s changes by as much as it is pulled, and nothing else does', (...size) => {
    for (const by of [-60, 30]) {
      const { design, stopped } = resize(starter, size, by);
      expect(sizeOf(design, size)).toBe(sizeOf(starter, size) + by);
      expect(stopped).toBeUndefined();
      expect(resize(design, size, -by).design).toEqual(starter);
    }
  });

  test.each([
    [['head', 'length'], 600, 'longest', 80, 'shortest'],
    [['head', 'width'], 500, 'widest', 60, 'thinnest'],
    [['tail', 'length'], 2500, 'longest', 100, 'shortest'],
  ] as const)('%s stops at %d mm, and says so', (size, most, whyMost, least, whyLeast) => {
    const long = resize(starter, [...size], 100_000);
    expect([sizeOf(long.design, [...size]), long.stopped]).toEqual([most, whyMost]);
    const short = resize(starter, [...size], -100_000);
    expect([sizeOf(short.design, [...size]), short.stopped]).toEqual([least, whyLeast]);
  });

  test('a tail gets no thicker than the body it grows from, which can be made wider first', () => {
    const { design, stopped } = resize(starter, ['tail', 'width'], 1000);
    expect(stopped).toBe('as thick as its body');
    const rounder = fatten(design, 0, 300).design;
    const more = resize(rounder, ['tail', 'width'], 1000).design;
    expect(sizeOf(more, ['tail', 'width'])).toBeGreaterThan(
      sizeOf(design, ['tail', 'width']) + 100,
    );
  });

  test('a tail thicker than it can be shown gets thinner from the first pull on', () => {
    const slim = fatten(starter, 0, -5000).design;
    const shown = resize(slim, ['tail', 'width'], 0).design;
    const thinner = resize(slim, ['tail', 'width'], -5).design;
    expect(sizeOf(thinner, ['tail', 'width'])).toBe(sizeOf(shown, ['tail', 'width']) - 5);
  });

  test('a head can have another style, and keeps its size', () => {
    const long = withHead(starter, 'long');
    expect(partsOf(long, 'head')[0]).toEqual({ ...partsOf(starter, 'head')[0], style: 'long' });
    expect(withHead(long, 'round')).toEqual(starter);
  });
});

describe('legs', () => {
  test('slide along the body by as much as they were pulled', () => {
    const { design, stopped } = slideLegs(starter, front, -100);
    const moved = (leg(starter, front)?.along ?? 0) - (leg(design, front)?.along ?? 0);
    // Places along a body are whole percentages of its length.
    expect(Math.abs((moved / 100) * spineLength(starter.spine) - 100)).toBeLessThan(10);
    expect(leg(design, hind)).toEqual(leg(starter, hind));
    expect(stopped).toBeUndefined();
  });

  test('stop when they meet the next pair, and push nothing away', () => {
    const { design, stopped } = slideLegs(starter, front, -5000);
    expect(leg(design, front)?.along).toBeGreaterThan(leg(design, hind)?.along ?? 100);
    expect(leg(design, hind)).toEqual(leg(starter, hind));
    expect(stopped).toBe('next to legs');
  });

  test('stop at the end of the body', () => {
    const { design, stopped } = slideLegs(starter, front, 5000);
    expect(leg(design, front)?.along).toBe(100);
    expect(stopped).toBe('end of body');
  });

  test('get longer and shorter, up to a limit', () => {
    expect(leg(lengthenLegs(starter, front, 150).design, front)?.length).toBe(
      (leg(starter, front)?.length ?? 0) + 150,
    );
    expect(lengthenLegs(starter, front, 9000).stopped).toBe('longest');
    expect(lengthenLegs(starter, front, -9000).stopped).toBe('shortest');
  });

  test('that were made short are as thick as before once they are long again', () => {
    const short = lengthenLegs(starter, front, -5000).design;
    expect(leg(short, front)?.width).toBeLessThan(50);
    const long = lengthenLegs(short, front, 320).design;
    expect(leg(long, front)).toEqual(leg(starter, front));
  });

  test('that got thin on a very short body fill out again when it gets longer', () => {
    const full = [1, 2].reduce((design) => addLegs(design)?.design ?? design, starter);
    const thickness = (design: Design) => legs(design).map(({ width }) => width);
    const short = stretch(full, -5000).design;
    expect(Math.max(...thickness(short))).toBeLessThan(120);
    expect(thickness(stretch(short, 560).design)).toEqual(thickness(full));
  });

  test('keep their thickness when they are pulled longer than usual', () => {
    const long = lengthenLegs(starter, front, 500).design;
    expect(leg(long, front)?.width).toBe(leg(starter, front)?.width);
  });

  test('can be added until there are four pairs, and each new pair stands on the ground', () => {
    let design = starter;
    for (const pairs of [3, 4]) {
      const added = addLegs(design);
      design = added?.design ?? starter;
      expect(legs(design)).toHaveLength(pairs);
      expect(standsOn(design)).toContain(added?.id);
    }
    expect(addLegs(design)).toBeUndefined();
  });

  test('can be added to a body without any, which then stands up', () => {
    const added = addLegs(ribbon);
    expect(standsOn(added?.design ?? ribbon)).toEqual([added?.id]);
  });

  test('that are added to any body stand on the ground', async () => {
    const stands = fc.property(randomDesign, (design) => {
      const added = addLegs(design);
      if (added) expect(standsOn(added.design)).toContain(added.id);
    });
    await fc.assert(stands, randomRuns(100));
  });

  test('go together with their feet and claws, and the others stay', () => {
    const [only] = legs(strider);
    const without = removeLegs(strider, only?.id ?? 0);
    for (const type of ['leg', 'foot', 'claws'] as const)
      expect(partsOf(without, type)).toEqual([]);
    expect(legs(removeLegs(starter, hind)).map(({ id }) => id)).toEqual([front]);
  });

  test('that stood before a pull are made to reach the ground again after it', () => {
    // A very short pair that no longer reaches, though its owner only slid it.
    const short = lengthenLegs(starter, front, -5000).design;
    expect(standsOn(short)).not.toContain(front);
    expect(standsOn(reachAgain(short, front))).toContain(front);
    expect(reachAgain(starter, front)).toEqual(starter);
  });
});

test('a new color is for the whole body, with a paler belly', () => {
  const { color } = paint(starter, '#2457a6');
  const brightness = (hex: string) => Number.parseInt(hex.slice(3, 5), 16);
  expect(color.base).toBe('#2457a6');
  expect(brightness(color.belly)).toBeGreaterThan(brightness(color.base));
});

test('a new color keeps the pattern, which can still be seen on it', () => {
  const brightness = (hex: string) =>
    [1, 3, 5].reduce((sum, at) => sum + Number.parseInt(hex.slice(at, at + 2), 16), 0);
  expect(starter.color.pattern).toBe('spots');
  for (const base of [
    starter.color.accent,
    '#e8604c',
    '#3f7fd6',
    '#f7cf46',
    '#8b929c',
    '#101014',
  ]) {
    const { color } = paint(starter, base);
    expect(color.pattern).toBe('spots');
    expect(Math.abs(brightness(color.accent) - brightness(base))).toBeGreaterThan(60);
  }
});

test('whatever a player does, in any order, the creature can always be saved and opened again', async () => {
  const by = fc.integer({ min: -3000, max: 3000 });
  const which = fc.nat({ max: 3 });
  const pull = (edit: (design: Design, id: number, by: number) => Design) =>
    fc.tuple(which, by).map(([n, mm]) => (design: Design) => {
      const one = legs(design)[n];
      return one ? edit(design, one.id, mm) : design;
    });
  const step = fc.oneof(
    by.map((mm) => (design: Design) => stretch(design, mm).design),
    fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), by).map(
      ([share, mm]) =>
        (design: Design) =>
          fatten(design, share, mm).design,
    ),
    fc.tuple(fc.constantFrom('head', 'tail'), fc.constantFrom('length', 'width'), by).map(
      ([type, field, mm]) =>
        (design: Design) =>
          resize(design, [type, field], mm).design,
    ),
    fc.constantFrom('round', 'long').map((style) => (design: Design) => withHead(design, style)),
    pull((design, id, mm) => slideLegs(design, id, mm).design),
    pull((design, id, mm) => lengthenLegs(design, id, mm).design),
    pull((design, id) => removeLegs(design, id)),
    pull((design, id) => reachAgain(design, id)),
    fc.constant((design: Design) => addLegs(design)?.design ?? design),
  );
  const stays = fc.property(randomDesign, fc.array(step, { maxLength: 8 }), (design, steps) => {
    const after = steps.reduce((now, change) => change(now), design);
    expect(loadDesign(saveDesign(after))).toEqual({ ok: true, design: after });
  });
  await fc.assert(stays, randomRuns(200));
});
