import { describe, expect, test } from 'vitest';
import { FollowCamera } from './follow-camera.ts';

const noLook = { right: 0, up: 0 };
const flat = () => ({ height: 0 });
const nest = { x: 10, z: 20, heading: 1 };
const lookingAt = (heading: number) => {
  const camera = new FollowCamera();
  camera.turn(0, { right: -heading, up: 0 }, undefined);
  return camera;
};

test('it stands behind the creature, above the ground, looking at it', () => {
  const { from, at } = new FollowCamera().behind(nest, () => ({ height: 5 }));
  expect(at.x).toBeCloseTo(10);
  expect(at.z).toBeCloseTo(20);
  expect(at.y).toBeGreaterThan(5);
  expect(from.x).toBeCloseTo(10);
  expect(from.z).toBeLessThan(15);
  expect(from.y).toBeGreaterThan(at.y);
});

test('dragging right shows more of what is to the right', () => {
  const camera = new FollowCamera();
  camera.turn(0.016, { right: 0.5, up: 0 }, undefined);
  const { from, at } = camera.behind(nest, flat);
  // Looking along +z, right is towards -x.
  expect(at.x - from.x).toBeLessThan(-1);
  expect(camera.looking).toBeCloseTo(-0.5);
});

test('dragging up and down looks up and down, but never over the top or through the ground', () => {
  const camera = new FollowCamera();
  camera.turn(0.016, { right: 0, up: -100 }, undefined);
  const above = camera.behind(nest, flat);
  expect(Math.hypot(above.from.x - above.at.x, above.from.z - above.at.z)).toBeGreaterThan(1);
  camera.turn(0.016, { right: 0, up: 100 }, undefined);
  const below = camera.behind(nest, flat);
  expect(below.from.y).toBeLessThan(above.from.y);
  expect(below.from.y).toBeGreaterThan(0.2);
});

test('a hill behind the creature does not swallow the camera', () => {
  const steep = (_: number, z: number) => ({ height: z < 16 ? 30 : 0 });
  expect(new FollowCamera().behind(nest, steep).from.y).toBeGreaterThan(30);
});

describe.each([
  ['16 ms', [0.016]],
  ['33 ms', [0.033]],
  ['50 ms', [0.05]],
  ['100 ms', [0.1]],
  ['uneven', [0.016, 0.1, 0.033, 0.016, 0.05]],
  ['a pause of 5 seconds between', [0.016, 5]],
])('with frames of %s', (_, frames) => {
  /** Turns the camera for this long while walking this way. */
  const follow = (camera: FollowCamera, walking: number | undefined, seconds: number) => {
    const seen = [camera.looking];
    for (let left = seconds, i = 0; left > 1e-9; i++) {
      const frame = Math.min(left, frames[i % frames.length] ?? left);
      camera.turn(frame, noLook, walking);
      seen.push(camera.looking);
      left -= frame;
    }
    return seen;
  };

  test('it swings behind a walking creature as fast as ever, and never past it', () => {
    const seen = follow(lookingAt(0), 2, 1);
    for (const [i, looking] of seen.entries()) {
      expect(looking).toBeLessThan(2);
      expect(looking).toBeGreaterThanOrEqual(seen[i - 1] ?? 0);
    }
    const smooth = lookingAt(0);
    for (let i = 0; i < 1000; i++) smooth.turn(0.001, noLook, 2);
    expect(seen.at(-1)).toBeCloseTo(smooth.looking, 6);
    expect(smooth.looking).toBeGreaterThan(0.5);
  });

  test('it turns the short way round', () => {
    expect(follow(lookingAt(3), -3, 5).at(-1)).toBeCloseTo(2 * Math.PI - 3, 1);
  });

  test('it leaves the view alone while the creature stands still', () => {
    expect(follow(lookingAt(1), undefined, 2).at(-1)).toBeCloseTo(1);
  });
});

test('it does not turn against a player who is looking around', () => {
  const camera = lookingAt(0);
  camera.turn(0.1, { right: -0.01, up: 0 }, 2);
  expect(camera.looking).toBeCloseTo(0.01);
});

describe('it stands where a whole creature can be seen', () => {
  test.each([
    ['tiny', 0.5, 0.3],
    ['ordinary', 1.7, 1],
    ['long', 5, 0.8],
    ['tall', 2, 2.4],
  ])('for a %s one', (_, long, high) => {
    const camera = new FollowCamera();
    camera.fit({ long, high });
    const { from, at } = camera.behind({ x: 0, z: 0, heading: 0 }, flat);
    const away = Math.hypot(from.x, from.z);
    // Clear of its rump, and near enough that a small one is no dot.
    expect(away).toBeGreaterThan(long / 2 + 1.5);
    expect(away).toBeLessThan(long + high * 1.5 + 3);
    // Its feet and its back are well inside the 45 degrees that the camera sees.
    const down = Math.atan2(from.y - at.y, away);
    const near = away - long / 2;
    for (const [height, distance] of [
      [0, near],
      [high, near],
      [high, away],
    ] as const)
      expect(Math.abs(Math.atan2(from.y - height, distance) - down)).toBeLessThan(0.36);
  });
});

test('it follows a creature that floats above the ground', () => {
  const [low, high] = [new FollowCamera(), new FollowCamera()].map((camera, i) =>
    camera.behind({ ...nest, ...(i === 1 && { y: 3 }) }, () => ({ height: 0 })),
  );
  expect((high?.at.y ?? 0) - (low?.at.y ?? 0)).toBeCloseTo(3);
  expect((high?.from.y ?? 0) - (low?.from.y ?? 0)).toBeCloseTo(3);
});
