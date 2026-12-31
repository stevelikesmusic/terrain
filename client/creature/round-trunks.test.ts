import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { change, partsOf, tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon } from '@terrain/shared/testing/examples.ts';
import { plantsOf } from '@terrain/shared/world/plants.ts';
import { trunksNear } from '@terrain/shared/world/trunks.ts';
import map from '@terrain/shared/world/valley.json' with { type: 'json' };
import { theValley } from '@terrain/shared/world/valley.ts';
import { Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { gettingAbout } from '../../server/getting-about.ts';
import { different } from '../testing/moving/different.ts';
import { quickStanding } from './standing.ts';
import { Stroll, type StrollOptions } from './strolling.ts';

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

type Near = NonNullable<StrollOptions['trunksNear']>;

/** Lets a creature go along a course among these trunks, and says where its rear and its tail are in each frame. */
function follow(design: Design, course: Course, seconds: number, trunks: Trunk[] | Near) {
  const near = typeof trunks === 'function' ? trunks : () => trunks;
  const stroll = new Stroll(quickStanding(design), { random: () => 0.8, trunksNear: near });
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
function depth(frame: Frame, { x, z, keep }: Trunk) {
  const depths = frame.flatMap(({ from, to, fromRadius, toRadius }) =>
    [0, 0.25, 0.5, 0.75, 1].map((share) => {
      const at = from.clone().lerp(to, share);
      const radius = fromRadius + (toRadius - fromRadius) * share;
      return keep + radius - Math.hypot(at.x - x, at.z - z);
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

/** For how many seconds at a time these depths are more than this, at most. */
function longest(depths: number[], metres: number) {
  let [now, most] = [0, 0];
  for (const deep of depths) {
    now = deep > metres ? now + FRAME : 0;
    most = Math.max(most, now);
  }
  return most;
}

const tree: Trunk = { x: 0, z: 0, keep: THICK };

/** The trunks of trees within some metres of here, without the saplings' stems. */
const everyTree = plantsOf(theValley(), 'tree');
const treesNear: Near = (x, z, metres) =>
  trunksNear(x, z, metres).filter((one) =>
    everyTree.some((tree) => tree.x === one.x && tree.z === one.z),
  );

/** The tree that is nearest to here, and not one of the saplings, which stop a creature too. */
function realTree(x: number, z: number): Trunk {
  const away = (one: { x: number; z: number }) => Math.hypot(one.x - x, one.z - z);
  const [nearest] = plantsOf(theValley(), 'tree').toSorted((a, b) => away(a) - away(b));
  if (!nearest) throw new Error('no tree there');
  return { x: nearest.x, z: nearest.z, keep: map.plants.tree.stops * nearest.size };
}

// The body without legs follows its head round a trunk, and only cuts the corner after a long, close turn.
describe.each<[string, Design, number, number, boolean]>([
  ['a long tail', longTailed, 0.75, 1.6, true],
  ['a long body without legs', ribbon, 0.55, 6, false],
])('%s', (_, design, near, farRound, isTail) => {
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
        if (isTail && speed > 5) {
          // Whoever whirls round a trunk like this has a tail that cuts through it now and then, but only for a moment.
          expect(longest(depths, 0.1)).toBeLessThan(0.25);
          continue;
        }
        expect(Math.max(...depths)).toBeLessThan(0.06);
      }
      // Without bending, it would have.
      expect(Math.max(...through)).toBeGreaterThan(0.15);
    });

    test('never jumps from one side of it to the other, up to half a turn round it', () => {
      // One that is wound all the way round it at a run comes loose with a flick.
      for (const course of [1, -1].flatMap((side) =>
        [0.6, 1.6, 3.1].map((turns) => around(near, speed, turns, side as 1 | -1)),
      )) {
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
        expect(Math.max(...frames.map((frame) => depth(frame, one)))).toBeLessThan(0.1);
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

test('every body bends round a real tree, straight past it and close round it, as its legs would take it', () => {
  const tree = realTree(-30, -50);
  const paceOf = gettingAbout(tuning);
  const through: number[] = [];
  for (const design of different)
    for (const run of [false, true]) {
      const pace = paceOf(design);
      const metres = (run ? pace.runMetresPerSecond : pace.walkMetresPerSecond) * FRAME;
      let you: Place = { x: tree.x - 0.3, z: tree.z - 4, heading: 0 };
      let round = 0;
      const places = Array.from({ length: Math.round(14 / metres) }, () => {
        const [east, south] = [tree.x - you.x, tree.z - you.z];
        // Once it is there, it pushes a little towards the tree, and so it goes most of the way round.
        const isRound = Math.hypot(east, south) < 1.6 && round < 5;
        if (isRound) round += metres;
        const way = isRound ? Math.atan2(east, south) + 1.35 : 0;
        you = walk(you, { x: Math.sin(way), z: Math.cos(way), run }, pace, FRAME);
        return you;
      });
      const course: Course = (seconds) => places[Math.round(seconds / FRAME)] as Place;
      const depths = (near: Trunk[] | Near) =>
        follow(design, course, places.length * FRAME, near).map((frame) => depth(frame, tree));
      through.push(Math.max(...depths([])));
      // At a run it may cut through for a moment.
      if (run) expect(longest(depths(trunksNear), 0.1)).toBeLessThan(0.25);
      else expect(Math.max(...depths(trunksNear))).toBeLessThan(0.1);
    }
  // Without bending, many of them would have gone through it.
  expect(through.filter((deep) => deep > 0.1).length).toBeGreaterThan(5);
});

/** The sharpest bend between two pieces that follow each other, seen from above, in degrees. */
function sharpest(frame: Frame) {
  const back = frame.filter(({ of }) => of === 'trunk').reverse();
  const ways = [
    ...back.map(({ from, to }) => Math.atan2(from.x - to.x, from.z - to.z)),
    ...frame
      .filter(({ of }) => of === 'tail')
      .map(({ from, to }) => Math.atan2(to.x - from.x, to.z - from.z)),
  ];
  const bends = ways.slice(1).map((way, i) => {
    const bend = way - (ways[i] as number);
    return Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend)));
  });
  return (Math.max(...bends) * 180) / Math.PI;
}

describe.each([
  ['the first creature', starter],
  ['a long tail', longTailed],
  ['the longest tail', different[8] as Design],
])('%s that goes round and round a real tree', (_, design) => {
  const tree = realTree(-30, -50);
  const pace = gettingAbout(tuning)(design);

  test.each([
    ['walks', false, 0.02],
    ['runs', true, 0.15],
  ])(
    'has a tail that neither flicks nor folds nor stays in the trunk when it %s',
    (_, run, often) => {
      for (const [side, start] of [
        [1, 1],
        [-1, 2],
        [1, 4],
      ] as const) {
        let you: Place = {
          x: tree.x + 3 * Math.sin(start),
          z: tree.z + 3 * Math.cos(start),
          heading: start,
        };
        const places = Array.from({ length: 10 / FRAME }, () => {
          const [east, south] = [tree.x - you.x, tree.z - you.z];
          const isClose = Math.hypot(east, south) < 1.4;
          const way = Math.atan2(east, south) + (isClose ? side * 1.35 : 0);
          you = walk(you, { x: Math.sin(way), z: Math.cos(way), run }, pace, FRAME);
          return you;
        });
        const course: Course = (seconds) => places[Math.round(seconds / FRAME)] as Place;
        const frames = follow(design, course, 10, treesNear);
        // Without any tree, the longest one moves up to 0.31 m in a frame.
        expect(Math.max(...moves(frames))).toBeLessThan(0.45);
        expect(Math.max(...frames.map(sharpest))).toBeLessThan(110);
        const depths = frames.map((frame) => depth(frame, tree));
        expect(longest(depths, 0.1)).toBeLessThan(0.35);
        expect(depths.filter((deep) => deep > 0.1).length / depths.length).toBeLessThan(often);
      }
    },
  );
});
