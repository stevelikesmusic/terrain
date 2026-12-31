import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { boundsOf } from '../creature/bounds.ts';
import { floorOf } from '../creature/floor.ts';
import { quickStanding } from '../creature/standing.ts';
import { depthUnder } from '../world/water-light.ts';
import { FollowCamera } from './follow-camera.ts';

const valley = theValley();
const waterAt = (x: number, z: number) => valley.waterAt(x, z)?.level;

const BODIES = {
  small: { long: 0.6, high: 0.4 },
  tall: { long: 1.5, high: 3 },
  legless: { long: 3, high: 0.3 },
};
/** Each is crossed from west to east, from dry land to dry land. */
const WATERS = {
  river: { z: 0, from: 10, to: 85 },
  stream: { z: 2, from: -55, to: -35 },
  pond: { z: 35, from: -82, to: -42 },
};

/** Walks a creature of this size across, with the camera behind it, and says where the eye was each frame. */
function cross(size: (typeof BODIES)['small'], { z, from, to }: (typeof WATERS)['river']) {
  const camera = new FollowCamera();
  camera.fit(size);
  // Looking east, the way it walks.
  camera.turn(0, { right: -Math.PI / 2, up: 0 }, undefined);
  return Array.from(
    { length: (to - from) * 20 },
    (_, i) =>
      camera.behind({ x: from + i / 20, z, heading: Math.PI / 2 }, valley.groundAt, waterAt).from,
  );
}

describe.each(Object.entries(WATERS))('crossing the %s', (name, water) => {
  test.each(Object.entries(BODIES))(
    'a %s creature never has a half wet picture, and its eye goes under at most once',
    (_, size) => {
      const eyes = cross(size, water);
      for (const eye of eyes) {
        const level = waterAt(eye.x, eye.z);
        if (level !== undefined) expect(Math.abs(eye.y - level)).toBeGreaterThan(0.2 - 1e-6);
      }
      const under = eyes.map((eye) => depthUnder(valley, eye) !== undefined);
      const changes = under.filter((is, i) => i > 0 && is !== under[i - 1]).length;
      expect([0, 2]).toContain(changes);
    },
  );

  test('leaves water behind it that was really there', () => {
    const wet = cross(BODIES.small, water).filter((eye) => waterAt(eye.x, eye.z) !== undefined);
    expect(wet.length, name).toBeGreaterThan(20);
  });
});

test('in the river the eye goes under with a small creature, and stays out with a tall one', () => {
  const goesUnder = (size: (typeof BODIES)['small']) =>
    cross(size, WATERS.river).some((eye) => depthUnder(valley, eye) !== undefined);
  expect(goesUnder(BODIES.small)).toBe(true);
  expect(goesUnder(BODIES.legless)).toBe(true);
  expect(goesUnder(BODIES.tall)).toBe(false);
});

describe('behind a creature that floats across the river', () => {
  const tall = change(starter, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = 1000;
  });
  /** Sides that the eye was on, from bank to bank, with the player looking up this far once it swims. */
  const sides = (design: typeof starter, up: number) => {
    const { back, front, top } = boundsOf(quickStanding(design).volumes);
    const camera = new FollowCamera();
    camera.fit({ long: front - back, high: top });
    camera.turn(0, { right: -Math.PI / 2, up: 0 }, undefined);
    const floor = floorOf(design, valley.groundAt, valley.surfaceAt);
    return Array.from({ length: 1500 }, (_, i) => {
      const x = 10 + i / 20;
      if (i === 400) camera.turn(0, { right: 0, up }, undefined);
      // A hand's breadth up and down, as it will bob.
      const y = floor(x, 0).height + 0.03 * Math.sin(i / 5);
      const eye = camera.behind({ x, z: 0, heading: 0, y }, valley.groundAt, waterAt).from;
      const level = waterAt(eye.x, eye.z);
      if (level !== undefined) expect(Math.abs(eye.y - level)).toBeGreaterThan(0.2 - 1e-6);
      return depthUnder(valley, eye) !== undefined;
    });
  };

  test.each([
    ['the first creature', starter],
    ['a tall one', tall],
  ])('the picture never flickers between above and below: %s', (_, design) => {
    for (const up of [0, 0.1, 0.15, 0.2, 10]) {
      const under = sides(design, up);
      const changes = under.filter((is, i) => i > 0 && is !== under[i - 1]).length;
      expect(changes).toBeLessThanOrEqual(2);
      // Looking down as usual, it stays above.
      if (up === 0) expect(under).not.toContain(true);
    }
  });

  test('dragged all the way, the eye goes under, and it is back above on land', () => {
    for (const design of [starter, tall]) {
      const under = sides(design, 10);
      // In the middle of the river, and then well out of it.
      expect(under[600]).toBe(true);
      expect(under.at(-1)).toBe(false);
    }
  });

  test('coming out of the water with the camera low, no frame jumps', () => {
    const camera = new FollowCamera();
    camera.turn(0, { right: -Math.PI / 2, up: 10 }, undefined);
    const floor = floorOf(starter, valley.groundAt, valley.surfaceAt);
    const dry = () => undefined;
    let last: number | undefined;
    for (let x = 45; x < 85; x += 0.05) {
      const { y } = camera.behind(
        { x, z: 0, heading: 0, y: floor(x, 0).height },
        valley.groundAt,
        dry,
      ).from;
      expect(Math.abs(y - (last ?? y))).toBeLessThan(0.15);
      last = y;
    }
  });
});
