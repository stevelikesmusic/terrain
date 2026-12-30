import { describe, expect, test } from 'vitest';
import { starter } from '../design/starter.ts';
import { tuning } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import { nearestTrunk } from '../world/trunks.ts';
import { besideBodies, bodiesNear, entersBody, roundBodies, wayOut } from './around-bodies.ts';
import { type Body, gapBetween } from './bodies-apart.ts';
import { sizeOf } from './body-size.ts';
import { roomOf } from './room.ts';
import { type Pace, type Place, type Push, walk } from './walk.ts';

const TICK = 1 / 30;
const room = 0.4;
const pace: Pace = {
  walkMetresPerSecond: 3,
  runMetresPerSecond: 8,
  turnAsideMetres: 0.5,
  roomMetres: room,
};
/** Someone who stands across the way of a creature that walks towards +z. */
const across: Body = { x: 0, z: 0, heading: Math.PI / 2, behind: 0.3, ahead: 0.6, room: 0.3 };
const COMPASS = [0, 1, 2, 3, 4, 5, 6, 7].map((eighth) => (eighth * Math.PI) / 4);

/** How far a creature that is only as long as it is wide is from touching this body. Below nothing, it is in it. */
const gap = (place: Place, body: Body) => gapBetween({ ...place, behind: 0, ahead: 0, room }, body);

function pushing(from: Place, push: Push, bodies: Body[], ticks: number) {
  const places = [from];
  for (let i = 0; i < ticks; i++)
    places.push(walk(places.at(-1) as Place, push, pace, TICK, bodies));
  return places;
}
const steps = (places: Place[]) =>
  places.slice(1).map((to, i) => {
    const from = places[i] as Place;
    return Math.hypot(to.x - from.x, to.z - from.z);
  });

describe.each([
  ['walks', false],
  ['runs', true],
])('a creature that %s at a body', (_, run) => {
  const metres = (run ? 8 : 3) * TICK;

  test.each(COMPASS)('goes round it by itself, whichever way it stands (%s)', (heading) => {
    for (const aside of [0, 0.05, -0.05, 0.4, -0.4]) {
      const body = { ...across, heading };
      const from = { x: aside, z: -3, heading: 0 };
      const places = pushing(from, { x: 0, z: 1, run }, [body], Math.ceil(9 / metres));
      for (const place of places) expect(gap(place, body)).toBeGreaterThan(-0.001);
      expect(places.at(-1)?.z).toBeGreaterThan(1.5);
      // It never stops on the way, and is never thrown further than it goes.
      expect(Math.max(...steps(places))).toBeLessThan(metres * 1.05);
      expect(Math.min(...steps(places))).toBeGreaterThan(metres * 0.5);
    }
  });
});

test('nobody is shoved: a creature that a body has walked into stays where it is, and can walk out any way', () => {
  for (const [x, z] of [
    [0, -0.35],
    [0.2, 0.1],
    [0, 0],
  ] as const) {
    const inside = { x, z, heading: 0 };
    expect(walk(inside, { x: 0, z: 0, run: false }, pace, TICK, [across])).toEqual(inside);
    for (const way of COMPASS) {
      const push = { x: Math.sin(way), z: Math.cos(way), run: false };
      const places = pushing(inside, push, [across], 90);
      expect(Math.max(...steps(places))).toBeLessThan(3 * TICK * 1.05);
      for (const [i, place] of places.slice(1).entries()) {
        const before = gap(places[i] as Place, across);
        expect(gap(place, across)).toBeGreaterThan(Math.min(0, before) - 0.001);
      }
      expect(gap(places.at(-1) as Place, across)).toBeGreaterThan(0);
    }
  }
});

test('a creature that goes on pushing at a body that has walked into it is soon out of it', () => {
  for (const x of [-0.2, 0, 0.3]) {
    // Half of its room deep, and always pushing at the middle.
    let place: Place = { x, z: -0.35, heading: 0 };
    for (let tick = 0; tick < 15; tick++) {
      const far = Math.hypot(place.x, place.z);
      const push = { x: -place.x / far, z: -place.z / far, run: false };
      place = walk(place, push, pace, TICK, [across]);
    }
    expect(gap(place, across)).toBeGreaterThan(-0.02);
  }
});

/** How often it turned one way and then back the other way. */
function wavers(places: Place[]) {
  const turns = places
    .slice(1)
    .map(({ heading }, i) => heading - (places[i] as Place).heading)
    .filter((turn) => Math.abs(turn) > 0.02);
  return turns.filter((turn, i) => turn * (turns[i - 1] ?? turn) < 0).length;
}

test('a creature goes round a whole row of bodies that stand too close to pass between', () => {
  const row = [-1.2, 0, 1.2].map((x) => ({ ...across, x }));
  for (const x of [-0.4, 0.1, 0.3, 0.9]) {
    const places = pushing({ x, z: -2, heading: 0 }, { x: 0, z: 1, run: false }, row, 150);
    for (const place of places)
      for (const body of row) expect(gap(place, body)).toBeGreaterThan(-0.001);
    expect(places.at(-1)?.z).toBeGreaterThan(1.5);
    // Aside, a little in and out at each of the two gaps, and back again behind them.
    expect(wavers(places)).toBeLessThanOrEqual(5);
  }
});

test('a creature that pushes into a dead end waits in it, without trembling or getting into a body', () => {
  const pocket = [
    { ...across, x: -0.15, z: 1 },
    { ...across, x: -1, z: 0.4, heading: 0 },
    { ...across, x: 1, z: 0.4, heading: 0 },
  ];
  for (const lean of [-0.3, 0, 0.3])
    for (const run of [false, true]) {
      const push = { x: lean, z: 1, run };
      const places = pushing({ x: 0, z: -1, heading: 0 }, push, pocket, 150);
      for (const place of places)
        for (const body of pocket) expect(gap(place, body)).toBeGreaterThan(-0.001);
      const end = places.slice(-90);
      expect(Math.max(...steps(end))).toBeLessThan(0.001);
      expect(wavers(end)).toBe(0);
      const back = pushing(places.at(-1) as Place, { x: 0, z: -1, run }, pocket, 60);
      expect(back.at(-1)?.z).toBeLessThan(-1);
    }
});

test('a body beside a tree pushes nobody into the trunk', () => {
  let from: Place | undefined;
  for (let x = -60; x < 60 && !from; x += 1) {
    const trunk = nearestTrunk(x, -50, room);
    if (trunk) from = { x: trunk.x, z: trunk.z - 3, heading: 0 };
  }
  if (!from) throw new Error('no tree there');
  const trunk = nearestTrunk(from.x, from.z + 3, room);
  if (!trunk) throw new Error('no tree there');
  for (const side of [-1, 1])
    for (const off of [0.9, 1.3, 1.8]) {
      const body = { ...across, x: trunk.x + side * off, z: trunk.z };
      for (const lean of [-0.1, 0, 0.1])
        for (const place of pushing(from, { x: lean, z: 1, run: true }, [body], 60)) {
          expect(Math.hypot(place.x - trunk.x, place.z - trunk.z)).toBeGreaterThan(
            trunk.keep - 0.001,
          );
          expect(gap(place, body)).toBeGreaterThan(-0.001);
        }
    }
});

describe('a creature between a tree and a body that has walked into it', () => {
  const trunk = nearestTrunk(0, -50, room) ?? nearestTrunk(-20, -50, room);
  if (!trunk) throw new Error('no tree there');

  test.each(COMPASS)('gets out by its own steps, and is not held there (%s)', (way) => {
    for (const run of [false, true])
      for (const aside of [-0.8, -0.6, 0.6, 0.8])
        for (const heading of COMPASS) {
          // It was going round the body, and came to the trunk.
          let place: Place = {
            x: trunk.x + Math.sin(way) * trunk.keep,
            z: trunk.z + Math.cos(way) * trunk.keep,
            heading: way + Math.PI,
          };
          // Nearly from the other side, 20 cm deep. From right behind it, only the body could make way.
          const [east, south] = [Math.sin(way + aside), Math.cos(way + aside)];
          const reach = (far: number) => ({
            ...{ ...across, heading },
            x: place.x + east * far,
            z: place.z + south * far,
          });
          let far = 2;
          while (gap(place, reach(far)) > -0.2) far -= 0.01;
          const body = reach(far);
          for (let tick = 0; tick < 15; tick++) {
            const [x, z] = [body.x - place.x, body.z - place.z];
            const push = { x: x / Math.hypot(x, z), z: z / Math.hypot(x, z), run };
            const next = walk(place, push, pace, TICK, [body]);
            expect(gap(next, body)).toBeGreaterThan(Math.min(0, gap(place, body)) - 0.001);
            const off = Math.hypot(next.x - trunk.x, next.z - trunk.z);
            expect(off).toBeGreaterThan(trunk.keep - 0.001);
            expect(Math.max(...steps([place, next]))).toBeLessThan((run ? 8 : 3) * TICK * 1.05);
            place = next;
          }
          expect(gap(place, body)).toBeGreaterThan(-0.05);
        }
  });
});

/** Someone as long as they are wide. */
const round = (x: number, z: number, wide = 0.25): Body => ({
  ...{ x, z, heading: 0, behind: 0, ahead: 0 },
  room: wide,
});

test.each([
  ['walk', false, 3],
  ['run', true, 8],
])(
  'a creature in a body that can go the way it pushes does so at a %s, and is not led straight out',
  (_, run, speed) => {
    // 20 cm deep in its side, and pushing along it: it goes along as much as out.
    const long: Body = { x: 0, z: 0, heading: Math.PI / 2, behind: 9, ahead: 9, room: 0.3 };
    const from = { x: 0, z: -0.5, heading: Math.PI / 2 };
    const to = walk(from, { x: 1, z: 0, run }, pace, TICK, [long]);
    expect(to.x).toBeGreaterThan(0.6 * speed * TICK);
  },
);

describe('the way out of a body', () => {
  const at = (x: number, z: number): Place => ({ x, z, heading: 0 });
  const from = at(0.4, 0);
  const step = ({ x, z }: { x: number; z: number }) => at(from.x + x * 0.1, from.z + z * 0.1);

  test('is the one that leads furthest out', () => {
    const out = wayOut(from, [round(0, 0)], 0.5, step);
    expect(out?.x).toBeCloseTo(0.5, 9);
    expect(out?.z).toBeCloseTo(0, 9);
  });

  test('never leads into another body, not even one that is less deep in it', () => {
    const other = round(1.15, 0);
    const out = wayOut(from, [round(0, 0), other], 0.5, step) as Place;
    expect(Math.hypot(out.x, out.z)).toBeGreaterThan(0.4);
    expect(Math.hypot(out.x - other.x, out.z)).toBeGreaterThan(0.75 - 1e-6);
  });

  test('is none for a creature in nobody, or when every way leads deeper', () => {
    expect(wayOut(at(2, 0), [round(0, 0)], 0.5, () => at(3, 0))).toBeUndefined();
    expect(wayOut(from, [round(0, 0)], 0.5, () => at(0.3, 0))).toBeUndefined();
    expect(wayOut(from, [round(0, 0)], 0.5, () => from)).toBeUndefined();
  });
});

test('only those who could be touched on the way matter', () => {
  const near = (body: Body) => bodiesNear({ x: 0, z: 0, heading: 0 }, [body], 0.5, 0.25).length;
  expect(near(round(0.99, 0))).toBe(1);
  // At exactly this distance they only just don't touch.
  expect(near(round(1, 0))).toBe(0);
  // Its rear is far off, but not its front.
  expect(near({ ...round(0, -3), ahead: 2.1 })).toBe(1);
});

test('a step enters a body when it goes into it or deeper, and not when it stays or leaves', () => {
  const at = (z: number): Place => ({ x: 0, z, heading: 0 });
  const enters = (from: number, to: number) => entersBody(at(from), at(to), [round(0, 0)], 0.5);
  expect(enters(-0.8, -0.749)).toBe(true);
  expect(enters(-0.8, -0.75)).toBe(false);
  expect(enters(-0.5, -0.499)).toBe(true);
  expect(enters(-0.5, -0.5)).toBe(false);
  expect(enters(-0.5, -0.501)).toBe(false);
});

describe('the way that a creature takes among bodies', () => {
  const options = { room: 0.5, turnAsideMetres: 0.5 };
  const wayAmong = (from: Place, asked: { x: number; z: number }, ...bodies: Body[]) =>
    roundBodies(from, asked, bodies, undefined, options);

  test('leads out of a body as much as along it, once it is 15 cm deep in it, and less before that', () => {
    const half = Math.SQRT1_2;
    // Around a body that isn't in the middle of the world, on each side of it.
    for (const [x, z] of [
      [1, 0],
      [0, 1],
      [-half, half],
      [-half, -half],
    ] as const) {
      const outAt = (far: number) => {
        const from = { x: 3 + x * far, z: 5 + z * far, heading: Math.atan2(z, -x) };
        const way = wayAmong(from, { x: z, z: -x }, round(3, 5));
        expect(Math.hypot(way.x, way.z)).toBeCloseTo(1, 9);
        const [along, out] = [way.x * z - way.z * x, way.x * x + way.z * z];
        return out / along;
      };
      expect(outAt(0.8)).toBeCloseTo(0, 9);
      expect(outAt(0.75)).toBeCloseTo(0, 9);
      expect(outAt(0.675)).toBeCloseTo(0.5, 9);
      expect(outAt(0.6)).toBeCloseTo(1, 9);
      expect(outAt(0.3)).toBeCloseTo(1, 9);
    }
  });

  test('is clear of the body that is nearest, in whatever order they come', () => {
    const from = { x: 0, z: 0, heading: 0 };
    // The wide one is nearer, though its middle is further away.
    const [wide, small] = [round(-1.1, 0.9, 0.9), round(0.65, 0.65, 0.25)];
    const way = wayAmong(from, { x: 0, z: 1 }, wide, small);
    expect(wayAmong(from, { x: 0, z: 1 }, small, wide)).toEqual(way);
    const middle = Math.hypot(wide.x, wide.z);
    const alone = wayAmong(from, wayAmong(from, { x: 0, z: 1 }, small), wide);
    expect(way).toEqual(alone);
    // It doesn't lead into it.
    expect((way.x * wide.x + way.z * wide.z) / middle).toBeLessThan(0.3);
  });

  /** Which side it goes round a body right ahead: 1 for its left, and -1 for its right. */
  const sideFor = (asked: number, { heading = 0, middle = 0 }) => {
    // Its flank is 1 m wide to either side, unless its middle is off to one side.
    const flank: Body = {
      ...{ x: middle, z: 0.8, heading: Math.PI / 2, room: 0.25 },
      behind: 1 + middle,
      ahead: 1 - middle,
    };
    const push = { x: asked, z: Math.sqrt(1 - asked ** 2) };
    return Math.sign(wayAmong({ x: 0, z: 0, heading }, push, flank).x);
  };

  test('goes to the side that a push clearly leans to, whichever way it was going', () => {
    expect(sideFor(0.4, { heading: -1, middle: 0.5 })).toBe(1);
    expect(sideFor(-0.4, { heading: 1, middle: -0.5 })).toBe(-1);
  });

  test('goes on to the side that it is going to when the push leans to neither', () => {
    expect(sideFor(0.2, { heading: -0.5, middle: -0.5 })).toBe(-1);
    expect(sideFor(-0.2, { heading: 0.5, middle: 0.5 })).toBe(1);
    // It faces a little to its left of the body, but not as far to its left as the push does.
    expect(sideFor(0.3, { heading: 0.1, middle: -0.5 })).toBe(-1);
    // It faces nearly all the way to its left.
    expect(sideFor(0.3, { heading: 1.4, middle: 0.5 })).toBe(1);
  });

  test('goes round the nearer end when it is going to neither side', () => {
    expect(sideFor(0, { middle: 0.5 })).toBe(-1);
    expect(sideFor(0, { middle: -0.5 })).toBe(1);
  });

  test('leans, or is going to a side, only from beyond the limit', () => {
    const push = { x: 0.35, z: Math.sqrt(1 - 0.35 ** 2) };
    const way = wayAmong({ x: 0, z: 0, heading: -1 }, push, round(0, 0.5));
    expect(Math.sign(way.x)).toBe(-1);
    expect(sideFor(0.1, { middle: -0.5 })).toBe(1);
    expect(sideFor(-0.1, { middle: 0.5 })).toBe(-1);
  });
});

describe('the ground that a body takes up', () => {
  test.each([
    ['the first creature', starter],
    ['one on long legs', strider],
  ])('is as wide as it needs between trees, and as long as it is: %s', (_, design) => {
    const size = sizeOf(design, tuning.trunks);
    expect(size.room).toBe(roomOf(design, tuning.trunks));
    const long = size.behind + size.ahead + 2 * size.room;
    const back = design.spine.reduce((sum, { length }) => sum + length, 0) / 1000;
    expect(long).toBeGreaterThan(back * 0.9);
    expect(long).toBeLessThan(back * 2);
  });

  test('two of them touch where their sides or their ends meet', () => {
    const other = (x: number, z: number, heading: number) => ({ ...across, x, z, heading });
    // Side by side, end to end, and with the front of one at the side of the other.
    expect(gapBetween(across, other(0, 0.6, Math.PI / 2))).toBeCloseTo(0, 9);
    expect(gapBetween(across, other(1.5, 0, Math.PI / 2))).toBeCloseTo(0, 9);
    expect(gapBetween(across, other(0, -1.5, 0))).toBeCloseTo(0.3, 9);
    expect(gapBetween(across, other(0, -0.2, 0))).toBeCloseTo(-0.6, 9);
  });
});

describe('at the edge of the valley', () => {
  const EDGE = 100;

  test.each(COMPASS.filter((_, i) => i % 2 === 0))(
    'a step beyond it goes to the edge and no further, with a body nearby (%s)',
    (way) => {
      const [east, south] = [Math.round(Math.sin(way)), Math.round(Math.cos(way))];
      const at = (far: number): Place => ({ x: east * far, z: south * far, heading: way });
      // The body stands inside, clear of the creature.
      const body = round(east * (EDGE - 0.85), south * (EDGE - 0.85));
      const to = besideBodies(at(EDGE), at(EDGE + 0.1), [body], 0.5, EDGE);
      expect(to).toEqual(at(EDGE));
    },
  );
});

describe('a creature that someone has walked into, and that pushes on into them', () => {
  /** Whether it stands still for good although pushing another way would get it at least a centimetre further out. */
  const isHeld = (from: Place, way: number, bodies: Body[]) => {
    const pushTo = (at: Place, to: number) =>
      walk(at, { x: Math.sin(to), z: Math.cos(to), run: false }, pace, TICK, bodies);
    const deepest = (at: Place) => Math.min(...bodies.map((body) => gap(at, body)));
    const at = pushing(from, { x: Math.sin(way), z: Math.cos(way), run: false }, bodies, 30).at(
      -1,
    ) as Place;
    const isStill = Math.max(...steps([at, pushTo(at, way)])) < 0.001;
    if (!isStill || deepest(at) > -0.02) return false;
    return COMPASS.some((other) => deepest(pushTo(at, other)) > deepest(at) + 0.01);
  };
  /** Bodies all round it at this distance, every way they can stand. */
  const round = (place: Place, far: number, way: number) =>
    COMPASS.map((heading) => ({
      ...{ ...across, heading },
      x: place.x + Math.sin(way) * far,
      z: place.z + Math.cos(way) * far,
    }));

  test('is never held between two of them while there is a way out', () => {
    const from = { x: 0, z: 0, heading: 0 };
    const held = COMPASS.flatMap((side) =>
      round(from, 0.6, 0).flatMap((one) =>
        round(from, 0.6, side).flatMap((other) =>
          COMPASS.filter((way) => isHeld(from, way, [one, other])),
        ),
      ),
    );
    expect(held).toEqual([]);
  });

  test('is never held against a tree while there is a way out', () => {
    const trunk = nearestTrunk(0, -50, room) ?? nearestTrunk(-20, -50, room);
    if (!trunk) throw new Error('no tree there');
    const held = COMPASS.flatMap((side) => {
      const from = {
        x: trunk.x + Math.sin(side) * trunk.keep,
        z: trunk.z + Math.cos(side) * trunk.keep,
        heading: 0,
      };
      return COMPASS.flatMap((at) =>
        round(from, 0.6, at).flatMap((body) => COMPASS.filter((way) => isHeld(from, way, [body]))),
      );
    });
    expect(held).toEqual([]);
  });
});
