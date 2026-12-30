import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { ribbon } from '@terrain/shared/testing/examples.ts';
import { Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { quickStanding } from './standing.ts';
import { Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const THICK = 0.3;
const flat = () => ({ height: 0 });
const longTailed = change(starter, (copy) => {
  for (const tail of partsOf(copy, 'tail')) tail.length = 1800;
});
/** Turns this far round a trunk, and goes on from there. */
type Course = (seconds: number) => Place;

/** Round a trunk in the middle of the world, this far from it, a part of a circle and then straight on. */
const around =
  (metres: number, speed: number, turns: number, side: 1 | -1): Course =>
  (seconds) => {
    const before = 4;
    const gone = seconds * speed - before;
    const arc = turns * metres;
    const angle = Math.max(0, Math.min(arc, gone)) / metres;
    const straight = gone - Math.max(0, Math.min(arc, gone));
    return {
      x: side * (-metres * Math.cos(angle) + Math.sin(angle) * straight),
      z: metres * Math.sin(angle) + Math.cos(angle) * straight,
      heading: side * angle,
    };
  };

/** Lets a creature go along a course among these trunks, and says where its rear and its tail are in each frame. */
function follow(design: Design, course: Course, seconds: number, trunks: Trunk[]) {
  const stroll = new Stroll(quickStanding(design), { random: () => 0.8, trunksNear: () => trunks });
  return Array.from({ length: Math.round(seconds / FRAME) }, (_, i) => {
    stroll.go(FRAME, course(i * FRAME), flat);
    const inWorld = ({ x, y, z }: Volume['from']) =>
      new Vector3(x, y, z).applyQuaternion(stroll.turn).add(stroll.at);
    return stroll.volumes
      .filter(({ of, from }) => of === 'tail' || (of === 'trunk' && from.z < -0.3))
      .map((one) => ({ ...one, from: inWorld(one.from), to: inWorld(one.to) }));
  });
}
type Frame = ReturnType<typeof follow>[number];

/** How deep the deepest part of these pieces is in a trunk, in metres. */
function depth(frame: Frame, { x, z }: Trunk) {
  const depths = frame.flatMap(({ from, to, fromRadius, toRadius }) =>
    [0, 0.25, 0.5, 0.75, 1].map((share) => {
      const at = from.clone().lerp(to, share);
      const radius = fromRadius + (toRadius - fromRadius) * share;
      return THICK + radius - Math.hypot(at.x - x, at.z - z);
    }),
  );
  return Math.max(0, ...depths);
}
const tips = (frames: Frame[]) => frames.map((frame) => frame.at(-1)?.to as Vector3);
/** How far the tip goes in each frame. */
const moves = (frames: Frame[]) =>
  tips(frames)
    .slice(1)
    .map((tip, i) => tip.distanceTo(tips(frames)[i] as Vector3));

const tree: Trunk = { x: 0, z: 0, keep: THICK };

// The body without legs follows its head round a trunk, and only cuts the corner after a long, close turn.
describe.each<[string, Design, number, number]>([
  ['a long tail', longTailed, 0.75, 1.6],
  ['a long body without legs', ribbon, 0.55, 6],
])('%s', (_, design, near, farRound) => {
  describe.each([
    ['at a walk', 3],
    ['at a run', 8],
  ])('%s', (_, speed) => {
    const seconds = 9 / speed + 1.5;
    const courses = [1, -1].flatMap((side) =>
      [1.6, 3.1, 6].map((turns) => around(near, speed, turns, side as 1 | -1)),
    );

    test('bends round a trunk that the creature turns round, and does not go through it', () => {
      const through: number[] = [];
      for (const course of courses) {
        const without = follow(design, course, seconds, []).map((frame) => depth(frame, tree));
        const depths = follow(design, course, seconds, [tree]).map((frame) => depth(frame, tree));
        through.push(Math.max(...without));
        expect(Math.max(...depths)).toBeLessThan(0.06);
      }
      // Without bending, it would have.
      expect(Math.max(...through)).toBeGreaterThan(0.15);
    });

    test('never jumps from one side of it to the other', () => {
      for (const course of courses) {
        const usual = Math.max(...moves(follow(design, course, seconds, [])));
        const most = Math.max(...moves(follow(design, course, seconds, [tree])));
        expect(most).toBeLessThan(usual + 1.5 * speed * FRAME);
      }
    });
  });

  test('swings back gently, and is soon as if there had been no trunk', () => {
    const course = around(near, 3, farRound, 1);
    const [with_, without] = [[tree], []].map((trunks) => tips(follow(design, course, 6, trunks)));
    const off = (with_ as Vector3[]).map((tip, i) =>
      tip.distanceTo((without as Vector3[])[i] as Vector3),
    );
    expect(Math.max(...off)).toBeGreaterThan(0.1);
    expect(off.at(-1)).toBeLessThan(0.01);
  });

  test('slides out from between two trunks', () => {
    const pair = [tree, { x: -1.7, z: 0.3, keep: THICK }];
    // Between them, and then sharply round the first one.
    for (const speed of [3, 8]) {
      const frames = follow(design, around(0.85, speed, 2.2, 1), 9 / speed + 2.5, pair);
      for (const one of pair)
        expect(Math.max(...frames.map((frame) => depth(frame, one)))).toBeLessThan(0.06);
      expect(Math.max(...moves(frames).slice(-20))).toBeLessThan(speed * FRAME * 1.3);
    }
  });
});

test('a tail that is held against a trunk by a creature that stands there comes to rest', () => {
  // It turns on the spot, with a trunk where its tail wants to be.
  const course: Course = (seconds) => ({ x: 0.2, z: 0.9, heading: Math.min(0.2, seconds - 1) });
  const frames = follow(longTailed, course, 8, [tree]);
  const settled = frames.slice(-120);
  expect(Math.max(...settled.map((frame) => depth(frame, tree)))).toBeLessThan(0.03);
  // It still swings a little by itself.
  expect(Math.max(...moves(settled))).toBeLessThan(0.02);
});
