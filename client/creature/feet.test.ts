import { paceOf } from '@terrain/shared/biology/pace.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { change, partsOf, tuning } from '@terrain/shared/testing/bodies.ts';
import { strider, trundler } from '@terrain/shared/testing/examples.ts';
import { randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { eightLegs, tall } from '../testing/moving/different.ts';
import { quickStanding } from './standing.ts';
import { type GroundAt, Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const flat: GroundAt = () => ({ height: 0 });

interface Seen {
  x: number;
  z: number;
  /** Of the sole, above the ground below it. */
  up: number;
}

/** A creature that goes at its own pace, moved as the server would. */
function creature(design: Design, groundAt = flat) {
  const stroll = new Stroll(quickStanding(design), { random: () => 0.8 });
  const pace = paceOf(design, tuning);
  let place: Place = { x: 0, z: 0, heading: 0 };
  const look = (): Seen[] =>
    stroll.volumes
      .filter(({ of }) => of === 'foot')
      .map(({ from, fromRadius, tall: high }) => {
        const { x, y, z } = new Vector3(from.x, from.y, from.z)
          .applyQuaternion(stroll.turn)
          .add(stroll.at);
        return { x, z, up: y - fromRadius * high - groundAt(x, z).height };
      });
  /** In every frame, how far the lowest point of these pieces is above the ground under it. */
  const heights: Record<'trunk' | 'legs', number[]> = { trunk: [], legs: [] };
  const lowest = (volumes: Volume[]) =>
    Math.min(
      ...volumes.flatMap(({ from, to, fromRadius, toRadius, tall: high }) =>
        [
          { at: from, radius: fromRadius },
          { at: to, radius: toRadius },
        ].map(({ at, radius }) => {
          const { x, y, z } = new Vector3(at.x, at.y, at.z)
            .applyQuaternion(stroll.turn)
            .add(stroll.at);
          return y - radius * high - groundAt(x, z).height;
        }),
      ),
    );
  const frame = () => {
    stroll.go(FRAME, place, groundAt);
    heights.trunk.push(lowest(stroll.volumes.filter(({ of }) => of === 'trunk')));
    heights.legs.push(lowest(stroll.volumes.filter(({ of }) => of === 'thigh' || of === 'shin')));
    return look();
  };
  const during = (seconds: number, move: (time: number) => void) =>
    Array.from({ length: Math.round(seconds / FRAME) }, (_, i) => {
      move((i + 1) * FRAME);
      return frame();
    });
  frame();
  return {
    pace,
    heights,
    /** Pushed this way, or not at all, and gives where its feet are in every frame. */
    go: (seconds: number, heading?: number, run = false) =>
      during(seconds, () => {
        const [x, z] = heading === undefined ? [0, 0] : [Math.sin(heading), Math.cos(heading)];
        place = walk(place, { x, z, run }, pace, FRAME);
      }),
    /** Turns on the spot, this many radians a second. */
    spin: (seconds: number, rate: number) => {
      const { heading } = place;
      return during(seconds, (time) => {
        place = { ...place, heading: heading + rate * time };
      });
    },
  };
}

const withLegs = (length: number) =>
  change(starter, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = length;
  });

const DOWN = 0.002;
/** How many metres each foot slides over the ground from frame to frame, for every time that it is down in both. */
const slides = (frames: Seen[][]) =>
  frames.slice(1).flatMap((feet, i) =>
    feet.flatMap(({ x, z, up }, n) => {
      const before = frames[i]?.[n] as Seen;
      return up < DOWN && before.up < DOWN ? [Math.hypot(x - before.x, z - before.z)] : [];
    }),
  );
/** How often each foot leaves the ground. */
const lifts = (frames: Seen[][]) =>
  (frames[0] as Seen[]).map(
    (_, n) =>
      frames.filter((feet, i) => {
        const [now, before] = [feet[n] as Seen, frames[i - 1]?.[n]];
        return before && before.up < DOWN && now.up >= DOWN;
      }).length,
  );

const legged: [string, Design][] = [
  ['two legs', strider],
  ['four legs', starter],
  ['four very long legs', tall],
  ['six legs', trundler],
  ['eight legs', eightLegs],
];
const GROUNDS: [string, GroundAt][] = [
  ['level ground', flat],
  ['a slope', (x, z) => ({ height: 0.3 * z - 0.15 * x })],
];

describe.each(legged)('on %s', (_, design) => {
  describe.each(GROUNDS)('feet stay exactly where they are put on %s', (_, groundAt) => {
    test.each<[string, (go: ReturnType<typeof creature>) => Seen[][]]>([
      ['starting and walking', ({ go }) => go(2.5, 0)],
      ['running', ({ go }) => go(2.5, 0, true)],
      ['stopping', ({ go }) => [...go(1.5, 0, true), ...go(1.5)]],
      ['turning', ({ go }) => [...go(1, 0), ...go(1, 1.2), ...go(1, -0.6)]],
      ['turning on the spot', ({ spin }) => spin(2, 2)],
    ])('%s', (_, move) => {
      const seen = slides(move(creature(design, groundAt)));
      expect(seen.length).toBeGreaterThan(20);
      expect(Math.max(...seen)).toBeLessThan(0.003);
    });
  });

  test('every leg steps at its own pace, and none so often that it is a blur', () => {
    for (const run of [false, true]) {
      const { go } = creature(design);
      go(1, 0, run);
      for (const times of lifts(go(3, 0, run))) {
        expect(times).toBeGreaterThanOrEqual(3);
        expect(times).toBeLessThanOrEqual(14);
      }
    }
  });

  test('steps round when it turns on the spot', () => {
    const { spin } = creature(design);
    for (const times of lifts(spin(1.5, 2))) expect(times).toBeGreaterThan(0);
  });

  test('a foot is off the ground at once when it starts', () => {
    const { go } = creature(design);
    go(2);
    const early = go(0.15, 0).at(-1) as Seen[];
    expect(Math.max(...early.map(({ up }) => up))).toBeGreaterThan(0.01);
  });

  test('the body stays up when it starts to run, and when it turns right round', () => {
    const { go, heights } = creature(design);
    const [stands] = heights.trunk as [number];
    go(1.5, 0, true);
    expect(Math.min(...heights.trunk)).toBeGreaterThan(stands * 0.6);
    go(1.5, Math.PI, true);
    expect(Math.min(...heights.trunk)).toBeGreaterThan(stands * 0.55);
    go(1);
    expect(Math.min(...heights.legs)).toBeGreaterThan(-0.01);
  });

  test('no foot jumps, also when it turns right round at a run', () => {
    const { go, pace } = creature(design);
    const seen = [...go(1, 0, true), ...go(0.8, Math.PI, true), ...go(0.8)];
    const fastest = seen.slice(1).flatMap((feet, i) =>
      feet.map(({ x, z }, n) => {
        const before = seen[i]?.[n] as Seen;
        return Math.hypot(x - before.x, z - before.z) / FRAME;
      }),
    );
    expect(Math.max(...fastest)).toBeLessThan(pace.runMetresPerSecond * 3.5);
  });
});

test.each([
  ['walking', false],
  ['running', true],
])('%s, long legs swing slowly and short ones quickly', (_, run) => {
  const steps = (length: number) => {
    const { go } = creature(withLegs(length));
    go(1, 0, run);
    return lifts(go(6, 0, run))[0] as number;
  };
  const [short, usual, long] = [steps(330), steps(500), steps(950)];
  expect(long).toBeLessThan(usual * 0.85);
  expect(short).toBeGreaterThan(usual * 1.1);
});

test('legs that stand almost straight keep an even rhythm at a run', () => {
  const { go } = creature(withLegs(500));
  go(1, 0, true);
  const frames = go(3, 0, true);
  (frames[0] as Seen[]).forEach((_, n) => {
    const isUp = frames.map((feet) => (feet[n] as Seen).up >= DOWN);
    const lifted = isUp.flatMap((up, i) => (up && isUp[i - 1] === false ? [i] : []));
    const between = lifted.slice(1).map((frame, i) => frame - (lifted[i] as number));
    expect(between.length).toBeGreaterThan(5);
    expect(Math.max(...between) - Math.min(...between)).toBeLessThanOrEqual(2);
  });
});

test('any body that stops has every foot down again within a second, and leaves it there', async () => {
  const stops = (design: Design) => {
    const standing = quickStanding(design);
    if (standing.carriedBy === 'belly') return;
    const { go } = creature(design);
    go(1.5, 0.5, true);
    const rests = go(2).slice(60);
    standing.legs.forEach(({ onGround }, n) => {
      if (!onGround) return;
      const [first, last] = [rests[0]?.[n] as Seen, rests.at(-1)?.[n] as Seen];
      expect(first.up).toBeLessThan(0.01);
      expect(Math.hypot(first.x - last.x, first.z - last.z)).toBeLessThan(0.005);
    });
  };
  await fc.assert(fc.property(randomDesign, stops), randomRuns(30));
});

/** Six legs, of which two are very short, and long thighs that bring its knees close to the ground. */
const lowKnees: Design = {
  ...starter,
  spine: [
    { length: 293, width: 266, depth: 147, bend: -14, hardness: 94 },
    { length: 255, width: 342, depth: 67, bend: -14, hardness: 86 },
    { length: 181, width: 263, depth: 101, bend: 1, hardness: 79 },
    { length: 142, width: 194, depth: 130, bend: -10, hardness: 15 },
    { length: 173, width: 365, depth: 140, bend: 15, hardness: 99 },
    { length: 259, width: 291, depth: 98, bend: -23, hardness: 29 },
    { length: 155, width: 259, depth: 119, bend: 2, hardness: 67 },
    { length: 280, width: 280, depth: 126, bend: -4, hardness: 77 },
    { length: 307, width: 330, depth: 77, bend: -33, hardness: 47 },
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { type: 'head', style: 'round', along: 0, around: 1, mirrored: false, hardness: 0, length: 80, width: 60, id: 1, on: 'spine' },
    { type: 'mouth', style: 'snout', along: 0, around: 1, mirrored: false, hardness: 0, length: 20, width: 20, id: 2, on: 1 },
    { type: 'eye', style: 'round', along: 0, around: 1, mirrored: false, hardness: 0, length: 10, width: 10, id: 3, on: 1 },
    { type: 'leg', style: 'plain', along: 0, around: 60, mirrored: true, hardness: 0, width: 30, length: 100, knee: 30, id: 4, on: 'spine' },
    { type: 'leg', style: 'plain', along: 25, around: 60, mirrored: true, hardness: 0, width: 76, length: 350, knee: 30, id: 5, on: 'spine' },
    { type: 'leg', style: 'plain', along: 50, around: 60, mirrored: true, hardness: 0, width: 264, length: 871, knee: 67, id: 6, on: 'spine' },
    { type: 'foot', style: 'paw', along: 0, around: 1, mirrored: false, hardness: 0, length: 30, width: 30, id: 7, on: 6 },
  ],
};

test('a foot that makes room for its knee goes no further than it has to, so that it never snaps back', () => {
  const { go } = creature(lowKnees);
  go(1.5, 0.5, true);
  const rests = go(2).slice(60);
  const down = quickStanding(lowKnees).legs.map(({ onGround }) => onGround);
  const snaps = rests.slice(1).flatMap((feet, i) =>
    feet
      .filter((_, n) => down[n])
      .map(({ x, z }, n) => {
        const before = rests[i]?.filter((_, n) => down[n])[n] as Seen;
        return Math.hypot(x - before.x, z - before.z);
      }),
  );
  expect(Math.max(...snaps)).toBeLessThan(0.001);
});

test('long legs that are folded as far as they go stay where they stand while the body shifts its weight', () => {
  const uneven = change(starter, (d) => {
    const [, front] = partsOf(d, 'leg');
    Object.assign(front ?? {}, { length: 1100, knee: 70, around: 110 });
  });
  const { go } = creature(uneven);
  go(1.5, 0.5, true);
  // Long enough to lean to both sides.
  const rests = go(10).slice(60);
  const [first] = rests as [Seen[]];
  const strayed = rests.flatMap((feet) =>
    feet.map(({ x, z }, n) => Math.hypot(x - (first[n]?.x ?? 0), z - (first[n]?.z ?? 0))),
  );
  expect(Math.max(...strayed)).toBeLessThan(0.002);
});

test.each([2122, 3069, 4016, 4053])(
  'feet stay where they stand while a body leans, also when its hip comes above its foot: bodies %i',
  async (seed) => {
    for (const design of await fc.sample(randomDesign, { numRuns: 20, seed })) {
      const standing = quickStanding(design);
      if (standing.carriedBy === 'belly') continue;
      const { go } = creature(design);
      go(1.5, 0.5, true);
      const rests = go(5).slice(60);
      const strayed = standing.legs.flatMap(({ onGround }, n) => {
        const first = rests[0]?.[n] as Seen;
        const from = ({ x, z }: Seen) => Math.hypot(x - first.x, z - first.z);
        return onGround ? rests.map((feet) => from(feet[n] as Seen)) : [];
      });
      expect(Math.max(0, ...strayed)).toBeLessThan(0.005);
    }
  },
);

test('nearly no body drops to the ground, or puts a leg into it, however suddenly it goes', async () => {
  const bodies = await fc.sample(randomDesign, { numRuns: 100, seed: 5 });
  const seen = bodies.flatMap((design) => {
    if (quickStanding(design).carriedBy === 'belly') return [];
    const { go, heights } = creature(design);
    const [stands] = heights.trunk as [number];
    go(1, 0, true);
    go(1.2, Math.PI, true);
    const isFlat = stands > 0.1 && Math.min(...heights.trunk) < stands / 4;
    return [{ isFlat, isDeep: Math.min(...heights.legs) < -0.03 }];
  });
  expect(seen.length).toBeGreaterThan(50);
  expect(seen.filter(({ isFlat }) => isFlat).length / seen.length).toBeLessThan(0.02);
  expect(seen.filter(({ isDeep }) => isDeep).length / seen.length).toBeLessThan(0.02);
});

test('the feet of nearly any body hardly ever slip, however it goes', async () => {
  const bodies = await fc.sample(randomDesign, { numRuns: 60, seed: 5 });
  const slipped = bodies.flatMap((design) => {
    if (quickStanding(design).carriedBy === 'belly') return [];
    const { go } = creature(design);
    const all = [...go(1, 0), ...go(1, 1.2), ...go(1, -1.9), ...go(1, 0, true), ...go(1)];
    return slides(all).map((metres) => metres > 0.003);
  });
  expect(slipped.length).toBeGreaterThan(5000);
  expect(slipped.filter(Boolean).length / slipped.length).toBeLessThan(0.02);
});
