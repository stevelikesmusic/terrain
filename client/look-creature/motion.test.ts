import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { FORWARD, one } from '../creature/numbers.ts';
import { BODIES, BONE, type BodyName } from './body.ts';
import { Motion } from './motion.ts';

const PACE = { walkMetresPerSecond: 3, runMetresPerSecond: 8 };
const FAST = 1 / 60;
const LONG = 1e-9;
const { groundAt } = theValley();
type Ground = (x: number, z: number) => { height: number };
const flat: Ground = () => ({ height: 0 });
const START = { x: -60, z: 40, heading: 0.4 };

interface Going {
  /** Which way it is pushed, or undefined for standing. */
  heading?: number;
  run?: boolean;
}

/** A creature that goes where the server says, drawn in frames of these lengths, over and over. */
function creature(name: BodyName, frames = [FAST], ground: Ground = groundAt) {
  const motion = new Motion(BODIES[name], ground, () => 0.5);
  let place: Place = START;
  let frame = 0;
  let inFrame = 0;
  motion.follow(0, place);
  /** Goes on for this long, and calls `look` after every frame. */
  const go = (seconds: number, { heading, run = false }: Going, look = () => {}) => {
    const push =
      heading === undefined
        ? { x: 0, z: 0, run }
        : { x: Math.sin(heading), z: Math.cos(heading), run };
    for (let left = seconds; left > LONG; ) {
      const step = Math.min(left, (frames[frame % frames.length] as number) - inFrame);
      place = walk(place, push, PACE, step);
      left -= step;
      inFrame += step;
      if (inFrame < (frames[frame % frames.length] as number) - LONG) continue;
      motion.follow(inFrame, place);
      inFrame = 0;
      frame++;
      look();
    }
  };
  const bone = (which: number) => {
    const spot = motion.bones[which]?.spot;
    if (!spot) throw new Error(`There is no bone ${which}`);
    return { x: spot.x, y: spot.y, z: spot.z };
  };
  return { motion, go, bone, place: () => place };
}

type Spot = { x: number; y: number; z: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flatApart = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
const names: BodyName[] = ['four', 'none'];

describe.each(names)('the body with %s legs', (name) => {
  test.each([
    ['16 ms', [0.016]],
    ['33 ms', [0.033]],
    ['50 ms', [0.05]],
    ['100 ms', [0.1]],
    ['uneven lengths', [0.016, 0.1, 0.033, 0.016, 0.05]],
  ])('stays whole and in its place with frames of %s', (_, frames) => {
    const { motion, go, bone, place } = creature(name, frames);
    const { joints, parents } = BODIES[name];
    const lengths = joints.map((joint, i) => {
      const parent = joints[parents[i] as number] ?? joint;
      return motion.size * Math.hypot(...joint.map((v, axis) => v - (parent[axis] as number)));
    });
    const check = () => {
      expect(flatApart(bone(BONE.chest), place())).toBeLessThan(3);
      parents.forEach((parent, i) => {
        if (parent < 0) return;
        expect(Math.abs(apart(bone(i), bone(parent)) - (lengths[i] as number))).toBeLessThan(0.2);
      });
    };
    go(1, {}, check);
    go(2, { heading: 0.4 }, check);
    go(2, { heading: 0.4, run: true }, check);
    go(1, { heading: -2.4, run: true }, check);
    go(1, { heading: 1.5 }, check);
    go(1, {}, check);
  });

  test('is where the server says at once after a pause of several seconds', () => {
    const { motion, go, bone, place } = creature(name);
    go(1, { heading: 0.4, run: true });
    const far = { x: place().x + 20, z: place().z + 20, heading: 1 };
    motion.follow(0.1, far);
    expect(flatApart(bone(BONE.chest), far)).toBeLessThan(1);
  });

  test('moves the same however long its frames take', () => {
    const [often, seldom] = [creature(name, [1 / 60]), creature(name, [0.1])];
    for (const { go } of [often, seldom]) {
      go(1.5, { heading: 0.4, run: true });
      go(0.5, { heading: 1.2 });
    }
    often.motion.bones.forEach((_, i) => {
      expect(apart(often.bone(i), seldom.bone(i))).toBeLessThan(0.1);
    });
  });

  test('turns to face the way it goes, the short way round, in about a second', () => {
    const { go, bone } = creature(name, [FAST], flat);
    go(1, { heading: 3 });
    const facing = () => {
      const [head, chest] = [bone(BONE.throat), bone(BONE.chest)];
      return Math.atan2(head.x - chest.x, head.z - chest.z);
    };
    const seen: number[] = [];
    go(1.2, { heading: -3 }, () => seen.push(Math.abs(facing())));
    // The long way round would face heading 0 on its way.
    expect(Math.min(...seen)).toBeGreaterThan(2);
    go(1.2, { heading: 0 });
    expect(Math.abs(facing())).toBeLessThan(0.7);
  });

  test('comes to rest after it stops, and not in the middle of a step', () => {
    const { motion, go } = creature(name, [FAST], flat);
    go(2.13, { heading: 0.4, run: true });
    go(1.5, {});
    const stood = motion.touching();
    expect(stood.length).toBeGreaterThan(3);
    expect(stood.every(({ isDown }) => isDown)).toBe(true);
    go(1, {}, () => {
      motion.touching().forEach((spot, i) => {
        expect(flatApart(spot, stood[i] as Spot)).toBeLessThan(0.005);
      });
    });
  });
});

describe('the body with four legs', () => {
  test.each([
    ['walking', { heading: 0.4 }],
    ['running', { heading: 0.4, run: true }],
    ['turning', { heading: 2.5 }],
  ])('keeps its feet where it put them while %s', (_, going) => {
    const { motion, go } = creature('four');
    go(1, { heading: 0.4 });
    let before = motion.touching();
    let steps = 0;
    go(3, going, () => {
      const now = motion.touching();
      now.forEach((foot, i) => {
        const was = before[i] as (typeof before)[number];
        if (foot.isDown && was.isDown) {
          expect(flatApart(foot, was)).toBeLessThan(0.001);
          expect(foot.y).toBeCloseTo(groundAt(foot.x, foot.z).height, 5);
        }
        if (foot.isDown && !was.isDown) steps++;
      });
      before = now;
    });
    expect(steps).toBeGreaterThan(12);
  });

  test('rests with its feet under it', () => {
    const { motion, go, place } = creature('four', [FAST], flat);
    go(2.13, { heading: 0.4, run: true });
    go(2, {});
    BODIES.four.legs.forEach(({ foot }, i) => {
      const [x = 0, , z = 0] = foot.map((v) => v * motion.size);
      const [sin, cos] = [Math.sin(place().heading), Math.cos(place().heading)];
      const home = { x: place().x + x * cos + z * sin, z: place().z - x * sin + z * cos };
      expect(flatApart(motion.touching()[i] as Spot, home)).toBeLessThan(0.1);
    });
  });

  /** Goes straight on, and measures how much its body moves. */
  const movement = (run: boolean) => {
    const { go, bone } = creature('four', [FAST], flat);
    go(1.5, { heading: 0, run });
    const seen: { height: number; aside: number; twist: number; arch: number }[] = [];
    go(2, { heading: 0, run }, () => {
      const [hips, back, chest] = [bone(BONE.hips), bone(BONE.back), bone(BONE.chest)];
      seen.push({
        height: back.y,
        aside: back.x,
        twist: Math.atan2(chest.x - hips.x, chest.z - hips.z),
        arch: back.y - (hips.y + chest.y) / 2,
      });
    });
    return {
      height: spread(seen.map(({ height }) => height)),
      aside: spread(seen.map(({ aside }) => aside)),
      twist: spread(seen.map(({ twist }) => twist)),
      arch: spread(seen.map(({ arch }) => arch)),
    };
  };

  test('sways from side to side as it walks, up and down, with its spine twisting', () => {
    const { height, aside, twist } = movement(false);
    expect(height).toBeGreaterThan(0.02);
    expect(aside).toBeGreaterThan(0.005);
    expect(twist).toBeGreaterThan(0.01);
  });

  test('bounds as it runs, with its back bending and stretching', () => {
    const { height, arch } = movement(true);
    expect(height).toBeGreaterThan(0.05);
    expect(arch).toBeGreaterThan(0.01);
  });
});

describe('the body without legs', () => {
  test('passes with all of itself over the winding way that its front took', () => {
    const { motion, go, bone } = creature('none', [FAST], flat);
    const way: Spot[] = [];
    go(4, { heading: 0.4 }, () => way.push(bone(BONE.chest)));
    const tail = bone(BONE.tail + 10);
    expect(Math.min(...way.map((spot) => flatApart(spot, tail)))).toBeLessThan(0.05);
    // The way winds, instead of being a straight line that a gliding body would follow.
    const across = way.slice(60).map(({ x, z }) => x * Math.cos(0.4) - z * Math.sin(0.4));
    expect(spread(across)).toBeGreaterThan(0.15 * motion.size);
  });

  test('lies on the ground along all its length', () => {
    const { go, bone } = creature('none');
    go(3, { heading: 0.9 }, () => {
      for (let i = 0; i < 20; i++) {
        const { x, y, z } = bone(BONE.tail + i);
        const above = y - groundAt(x, z).height;
        expect(above).toBeGreaterThan(-0.05);
        expect(above).toBeLessThan(0.6);
      }
    });
  });

  /** How far its neck faces from where its head does. */
  const twist = (motion: Motion) => {
    const faces = (which: number) =>
      FORWARD.clone().applyQuaternion(one(motion.bones, which).turn).setY(0);
    return faces(BONE.neck).angleTo(faces(BONE.head));
  };
  /** The most of it while it does this for 2 seconds. */
  const mostTwist = ({ motion, go }: ReturnType<typeof creature>, going: Going) => {
    let most = 0;
    go(2, going, () => {
      most = Math.max(most, twist(motion));
    });
    return most;
  };

  test('holds its neck as straight after a sudden stop as while it walks', () => {
    const snake = creature('none');
    const walking = mostTwist(snake, { heading: 0.4 });
    mostTwist(snake, { heading: 0.4, run: true });
    // About 5 degrees more can be left, depending on where in its winding it stops.
    expect(mostTwist(snake, {})).toBeLessThan(walking + 0.1);
  });

  test.each([
    ['aside', Math.PI / 2],
    ['round', Math.PI],
  ])('never has its throat on its back when it turns %s after a run', (_, turn) => {
    const snake = creature('none');
    mostTwist(snake, { heading: 0.4, run: true });
    expect(mostTwist(snake, { heading: 0.4 + turn })).toBeLessThan(Math.PI / 2);
  });

  test.each([2 / 60, 4 / 60, 6 / 60, 12 / 60])(
    'stays stretched out after a tap of %s s the other way',
    (tap) => {
      for (let lead = 1.5; lead < 2.5; lead += 0.05) {
        const { go, bone } = creature('none', [FAST], flat);
        go(lead, { heading: 0.4, run: true });
        const tip = BONE.tail + BODIES.none.tailBones - 1;
        const joints = [BONE.neck, BONE.chest, BONE.hips, BONE.tail + 10, tip];
        let before = joints.map(bone);
        const look = () => {
          const now = joints.map(bone);
          now.forEach((spot, i) => {
            expect(apart(spot, one(before, i))).toBeLessThan(0.5);
          });
          before = now;
        };
        go(tap, { heading: 0.4 + Math.PI, run: true }, look);
        go(2, {}, look);
        expect(apart(bone(BONE.neck), bone(tip))).toBeGreaterThan(1.5);
      }
    },
  );

  // After a stop on an uneven network, the last of a correction is still melting away.
  test.each([
    ['forward', 0.4],
    ['backward', 0.4 + Math.PI],
    ['aside', 0.4 + Math.PI / 2],
  ])('holds its neck straight when its place still drifts %s after a stop', (_, way) => {
    for (let lead = 1.5; lead < 2.5; lead += 0.1) {
      const snake = creature('none', [FAST], flat);
      const walking = mostTwist(snake, { heading: 0.4 });
      snake.go(lead, { heading: 0.4, run: true });
      const stopped = snake.place();
      let most = 0;
      for (let t = FAST; t < 2; t += FAST) {
        const drift = 0.2 * (1 - Math.exp(-4 * t));
        const place = { ...stopped };
        place.x += Math.sin(way) * drift;
        place.z += Math.cos(way) * drift;
        snake.motion.follow(FAST, place);
        most = Math.max(most, twist(snake.motion));
      }
      expect(most).toBeLessThan(walking + 0.15);
    }
  });
});
