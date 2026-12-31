import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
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
