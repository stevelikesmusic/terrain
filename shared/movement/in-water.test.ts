import { describe, expect, test } from 'vitest';
import { paceOf } from '../biology/pace.ts';
import { swimmingOf } from '../biology/swimming.ts';
import type { Design } from '../design/format.ts';
import { starter } from '../design/starter.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { ribbon } from '../testing/examples.ts';
import { theValley } from '../world/valley.ts';
import { sizeOf } from './body-size.ts';
import { inWater } from './in-water.ts';
import { stanceOf } from './stance.ts';
import { trunkAt } from './trunk.ts';
import { type Pace, type Place, walk } from './walk.ts';

const withLegs = (length: number) =>
  change(starter, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = length;
  });
const small = withLegs(320);
const tall = withLegs(1000);
const legless = withoutParts(starter, 'leg', 'foot');
const BODIES: [string, Design][] = [
  ['small', small],
  ['tall', tall],
  ['legless', legless],
];

const valley = theValley();
const TICK = 1 / 30;
const EAST = Math.PI / 2;

/** As the server has it for a player. */
const moves = (design: Design) => {
  const size = sizeOf(design, tuning.trunks);
  return {
    ...paceOf(design, tuning),
    swimming: swimmingOf(design, tuning),
    roomMetres: size.room,
    turnAsideMetres: tuning.trunks.turnAsideMetres,
    size,
  } satisfies Pace;
};
const toward = (heading: number, run: boolean) => ({
  x: Math.sin(heading),
  z: Math.cos(heading),
  run,
});
const depthAt = ({ x, z }: { x: number; z: number }) => valley.waterAt(x, z)?.depth ?? 0;
const steepness = ({ x, z }: Place) => {
  const { slope } = valley.groundAt(x, z);
  return Math.hypot(slope.x, slope.z);
};
const metres = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);
/** Where it is after each tick of being pushed this way, until it has arrived or this much time is over. */
function going(
  from: Place,
  heading: number,
  run: boolean,
  pace: Pace,
  hasArrived: (at: Place) => boolean,
  seconds = 90,
) {
  const places = [from];
  while (places.length < seconds / TICK && !hasArrived(places.at(-1) as Place))
    places.push(walk(places.at(-1) as Place, toward(heading, run), pace, TICK));
  return places;
}

/** Each is crossed from west to east, from dry land to dry land. */
const WATERS = [
  ['river', { z: 0, from: 10, to: 85 }],
  ['stream', { z: 2, from: -55, to: -35 }],
  ['pond', { z: 35, from: -82, to: -46 }],
] as const;

describe.each(WATERS)('across the %s', (_, { z, from, to }) => {
  describe.each(BODIES)('a %s creature', (_name, design) => {
    const pace = moves(design);
    test.each([
      ['walking', false],
      ['running', true],
    ])('gets to the other side %s, with no jump in speed or height', (_how, run) => {
      const places = going({ x: from, z, heading: EAST }, EAST, run, pace, ({ x }) => x > to);
      expect((places.at(-1) as Place).x).toBeGreaterThan(to);
      expect(Math.max(...places.map(depthAt))).toBeGreaterThan(0.3);

      const speeds = places.slice(1).map((at, i) => metres(at, places[i] as Place) / TICK);
      const land = run ? pace.runMetresPerSecond : pace.walkMetresPerSecond;
      const heights = places.map((at) => inWater(at, pace.swimming.draughtMetres).height);
      for (let i = 1; i < speeds.length; i++) {
        const [now, before] = [speeds[i] as number, speeds[i - 1] as number];
        expect(Math.abs(now - before)).toBeLessThan(land * 0.2);
      }
      for (const [i, height] of heights.slice(1).entries()) {
        const [before, at] = [places[i], places[i + 1]] as [Place, Place];
        const steep = Math.max(...[before, at].map(steepness));
        // No quicker than the ground itself takes it up or down there. A tick can cross a fold in the ground.
        const climbs = Math.abs(height - (heights[i] as number));
        expect(climbs).toBeLessThan(steep * metres(at, before) + 0.03);
      }
    });
  });
});

test('up a bank of the stream that begins under water, a flat body gets quicker little by little', () => {
  const pace = moves(legless);
  // Between two points of the grid the bed ends here, and the ground is still 15 cm under the surface.
  const edge = { x: -81.5, z: -42.5 };
  for (const heading of [0, 1, 2, 3].map((quarter) => (quarter * Math.PI) / 2)) {
    const from = { x: edge.x - 2 * Math.sin(heading), z: edge.z - 2 * Math.cos(heading), heading };
    const places = going(from, heading, true, pace, (at) => metres(at, from) > 4);
    const speeds = places.slice(1).map((at, i) => metres(at, places[i] as Place) / TICK);
    for (const [i, speed] of speeds.slice(1).entries())
      expect(Math.abs(speed - (speeds[i] as number))).toBeLessThan(0.15 * pace.runMetresPerSecond);
  }
});

describe('the deeper the water is on this body', () => {
  /** From the bank into the river, straight across. */
  const intoRiver = Array.from({ length: 80 }, (_, i) => ({
    x: 14 + i * 0.25,
    z: 0,
    heading: EAST,
  }));
  const speedAt = (place: Place, pace: Pace, run: boolean) =>
    metres(place, walk(place, toward(EAST, run), pace, 0.001)) / 0.001;

  test.each([...BODIES, ['quick in the water', ribbon] as [string, Design]])(
    'the slower a %s one goes, until it swims',
    (_, design) => {
      const pace = moves(design);
      for (const run of [false, true]) {
        const speeds = intoRiver.map((place) => speedAt(place, pace, run));
        const land = run ? pace.runMetresPerSecond : pace.walkMetresPerSecond;
        expect(speeds[0]).toBeCloseTo(land, 5);
        expect(speeds.at(-1)).toBeCloseTo(Math.min(land, pace.swimming.metresPerSecond), 5);
        const byDepth = intoRiver
          .map((place, i) => ({ depth: depthAt(place), speed: speeds[i] as number }))
          .sort((a, b) => a.depth - b.depth);
        for (const [i, { speed }] of byDepth.entries())
          expect(speed).toBeLessThanOrEqual((byDepth[i - 1]?.speed ?? land) + 1e-6);
      }
    },
  );

  test('a tall one wades where a small one swims, and is slowed down less', () => {
    const chestDeep = intoRiver.find((place) => depthAt(place) > 0.7) as Place;
    const [low, high] = [moves(small), moves(tall)];
    expect(inWater(chestDeep, low.swimming.draughtMetres).deep).toBeGreaterThan(1);
    expect(inWater(chestDeep, high.swimming.draughtMetres).deep).toBeLessThan(1);
    const kept = (pace: Pace) => speedAt(chestDeep, pace, true) / pace.runMetresPerSecond;
    expect(kept(high)).toBeGreaterThan(kept(low) * 1.3);
  });
});

describe('how high a body is', () => {
  const inPool = { x: 45, z: 150 };
  const onLand = { x: 90, z: 0 };

  test('on land and in the shallows it stands on the ground', () => {
    const { draughtMetres } = moves(tall).swimming;
    const shallow = { x: 20, z: -200 };
    expect(depthAt(shallow)).toBeGreaterThan(0.3);
    for (const place of [onLand, shallow])
      expect(inWater(place, draughtMetres).height).toBe(valley.groundAt(place.x, place.z).height);
  });

  test.each(BODIES)(
    'a %s one floats at the surface, with its back out of the water',
    (_, design) => {
      const { draughtMetres } = moves(design).swimming;
      // The river is at 0. A creature saved while it walked on the bed is up here too.
      expect(inWater(inPool, draughtMetres).height).toBeCloseTo(-draughtMetres, 10);
      const standing = sizeOfBack(design);
      expect(draughtMetres).toBeGreaterThan(standing.belly);
      expect(draughtMetres).toBeLessThan(standing.back);
    },
  );
});

/** How high the lowest and the highest point of the back are above the ground, as it stands there. */
function sizeOfBack(design: Design) {
  const stance = stanceOf(design);
  const pose = stance.carriedBy === 'legs' ? stance.poses[0] : undefined;
  const { volumes, lowest } = trunkAt(design, pose?.tilt ?? 0, pose?.height ?? 0);
  const ground = pose ? 0 : lowest;
  const back = volumes.filter(({ of }) => of === 'trunk');
  return {
    belly: Math.min(...back.map((one) => one.from.y - one.fromRadius * one.tall)) - ground,
    back: Math.max(...back.map((one) => one.from.y + one.fromRadius * one.tall)) - ground,
  };
}

describe('nobody gets stuck in the water', () => {
  const middles = [
    ['the deep pool', { x: 45, z: 150 }],
    ['the river in the north', { x: 34, z: -140 }],
    ['the stream', { x: -84.5, z: -41.5 }],
    ...valley.ponds.map((pond, i) => [`pond ${i + 1}`, pond] as const),
  ] as const;

  test.each(middles)('from the middle of %s, every body gets out', (_, { x, z }) => {
    for (const [, design] of BODIES) {
      const pace = moves(design);
      const isOut = (at: Place) => metres(at, { x, z, heading: 0 }) > 3 && depthAt(at) === 0;
      const ways = [0, 1, 2, 3].map((quarter) => (quarter * Math.PI) / 2);
      const out = ways.some((way) =>
        isOut(going({ x, z, heading: way }, way, false, pace, isOut, 60).at(-1) as Place),
      );
      expect(out).toBe(true);
    }
  });

  test('swimming slantwise at a steep bank, it goes on along it or climbs out', () => {
    const pace = moves(small);
    const from = { x: 45, z: 0, heading: 0 };
    const places = going(from, 0.3, true, pace, () => false, 20);
    for (const [i, at] of places.slice(1).entries())
      expect(metres(at, places[i] as Place)).toBeGreaterThan(0.01);
  });

  test('stopping halfway, it stays where it is, and can go on or turn back', () => {
    const pace = moves(legless);
    const half = going({ x: 10, z: 0, heading: EAST }, EAST, true, pace, ({ x }) => x > 40).at(
      -1,
    ) as Place;
    expect(walk(half, { x: 0, z: 0, run: false }, pace, TICK)).toEqual(half);
    for (const [way, hasArrived] of [
      [EAST, ({ x }: Place) => x > 80],
      [-EAST, ({ x }: Place) => x < 14],
    ] as const)
      expect(hasArrived(going(half, way, true, pace, hasArrived).at(-1) as Place)).toBe(true);
  });
});
