import { describe, expect, it } from 'vitest';
import { inside, type Pace, type Place, type Push, walk } from '../movement/walk.ts';
import { tuning } from '../testing/bodies.ts';
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import map from './valley.json' with { type: 'json' };
import { nearestTrunk, readyTrunks, trunksNear } from './trunks.ts';
import { theValley } from './valley.ts';

const TICK = 1 / 30;
const valley = theValley();
const trees = plantsOf(valley, 'tree');
const { stops } = map.plants.tree;
const saplings = saplingsOf(valley);
/** Everything that stops a creature, with how far out from its middle it does. */
const things = [...trees.map(({ x, z, size }) => ({ x, z, radius: stops * size })), ...saplings];
const { leastRoomMetres: thin, mostRoomMetres: wide, turnAsideMetres } = tuning.trunks;

const pace = (roomMetres: number, run = 8): Pace => ({
  walkMetresPerSecond: 3,
  runMetresPerSecond: run,
  stopShortOfEdgeMetres: tuning.movement.stopShortOfEdgeMetres,
  turnAsideMetres,
  roomMetres,
});

/** How far a creature of this width is from touching the nearest trunk or stem. Below nothing, it is inside one. */
function clearance({ x, z }: Place, room: number): number {
  return Math.min(...things.map((one) => Math.hypot(x - one.x, z - one.z) - one.radius - room));
}

/** Where a creature is after each tick of pushing one way. */
function pushing(from: Place, push: Push, with_: Pace, ticks: number): Place[] {
  const places = [from];
  for (let i = 0; i < ticks; i++) places.push(walk(places.at(-1) as Place, push, with_, TICK));
  return places;
}

/** A tree well away from the edge of the valley. */
const tree = trees.find(({ x, z }) => Math.abs(x) < 100 && Math.abs(z) < 100) as (typeof trees)[0];
const south = (metres: number, aside = 0): Place => ({
  x: tree.x + aside,
  z: tree.z - metres,
  heading: 0,
});
const NORTH = { x: 0, z: 1, run: false };

describe.each([
  ['a thin', thin],
  ['a wide', wide],
])('%s creature that walks into a tree', (_, room) => {
  it.each([0, 0.05, -0.05, 0.4])('goes round it, %s m off its middle', (aside) => {
    for (const run of [false, true]) {
      const places = pushing(south(4, aside), { ...NORTH, run }, pace(room), run ? 40 : 100);
      for (const place of places) expect(clearance(place, room)).toBeGreaterThan(-0.001);
      expect((places.at(-1) as Place).z).toBeGreaterThan(tree.z + 1);
    }
  });

  it('goes on without ever stepping back, so that its feet have nothing to tremble about', () => {
    const places = pushing(south(4), NORTH, pace(room), 100);
    for (const [i, place] of places.slice(1).entries())
      expect(place.z).toBeGreaterThanOrEqual((places[i] as Place).z - 1e-9);
  });
});

it('keeps a wide creature further from the trunk than a thin one', () => {
  const nearest = (room: number) =>
    Math.min(
      ...pushing(south(4), NORTH, pace(room), 100).map(({ x, z }) =>
        Math.hypot(x - tree.x, z - tree.z),
      ),
    );
  expect(nearest(wide) - nearest(thin)).toBeCloseTo(wide - thin, 1);
});

it('cannot jump over a trunk, however fast it runs', () => {
  const room = thin;
  const fast = pace(room, 30);
  for (const aside of [0, 0.2, 0.4]) {
    let from = south(3, aside);
    for (let i = 0; i < 8; i++) {
      const to = walk(from, { ...NORTH, run: true }, fast, TICK);
      // Also half way through the tick it is clear, so it did not pass through.
      const half = { ...from, x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
      expect(clearance(half, room)).toBeGreaterThan(-0.15);
      expect(clearance(to, room)).toBeGreaterThan(-0.001);
      from = to;
    }
  }
});

it('moves a creature that stands in a trunk out of it, as one that grew wider beside it', () => {
  for (const [x, z] of [
    [tree.x, tree.z],
    [tree.x + 0.2, tree.z - 0.1],
  ] as const) {
    const out = inside({ x, z, heading: 1 }, pace(wide));
    expect(clearance(out, wide)).toBeGreaterThan(-0.001);
    expect(Math.hypot(out.x - x, out.z - z)).toBeLessThan(stops * tree.size + wide + 0.01);
    expect(out.heading).toBe(1);
  }
});

it('never traps anyone: between any two trunks there is room for the widest creature', () => {
  for (const [i, one] of trees.entries())
    for (const other of trees.slice(i + 1)) {
      if (Math.abs(one.x - other.x) > 5) continue;
      const between =
        Math.hypot(one.x - other.x, one.z - other.z) - stops * (one.size + other.size);
      expect(between).toBeGreaterThan(2 * wide + 0.2);
    }
});

it('never leaves a creature in a trunk, also where one stands at the edge of the valley', () => {
  const limit = valley.half - tuning.movement.stopShortOfEdgeMetres;
  const atEdge = trees.filter(
    ({ x, z, size }) => Math.max(Math.abs(x), Math.abs(z)) + stops * size + wide > limit,
  );
  expect(atEdge.length).toBeGreaterThan(0);
  for (const one of atEdge)
    for (let turn = 0; turn < 16; turn++) {
      const angle = (turn / 16) * 2 * Math.PI;
      const from = inside(
        { x: one.x + Math.sin(angle), z: one.z + Math.cos(angle), heading: 0 },
        pace(wide),
      );
      const push = { x: -Math.sin(angle), z: -Math.cos(angle), run: true };
      for (const place of pushing(from, push, pace(wide), 30)) {
        expect(clearance(place, wide)).toBeGreaterThan(-0.001);
        expect(Math.max(Math.abs(place.x), Math.abs(place.z))).toBeLessThanOrEqual(limit);
      }
    }
});

it('leaves where players start clear', () => {
  expect(clearance({ x: 0, z: 0, heading: 0 }, wide)).toBeGreaterThan(5);
});

it('lets everyone walk through bushes and ferns', () => {
  for (const kind of ['shrub', 'fern'] as const) {
    const plant = plantsOf(valley, kind).find(
      ({ x, z }) =>
        Math.max(Math.abs(x), Math.abs(z)) < 200 &&
        [-1, -0.5, 0, 0.5, 1].every(
          (south) => clearance({ x, z: z + south, heading: 0 }, wide) > turnAsideMetres,
        ),
    );
    if (!plant) throw new Error(`no ${kind} in the open`);
    const from = { x: plant.x, z: plant.z - 1, heading: 0 };
    const to = pushing(from, NORTH, pace(wide), 20).at(-1) as Place;
    expect(to.x).toBe(from.x);
    expect(to.z).toBeCloseTo(from.z + 2, 6);
  }
});

it('lets a creature wander through the woods for a long time and always get on', () => {
  let n = 7;
  const roll = () => {
    n = (n * 48271) % 2147483647;
    return n / 2147483647;
  };
  for (const room of [thin, wide]) {
    // Moved clear first, as anyone is who comes into the world inside something.
    let from = inside({ x: tree.x + 2, z: tree.z + 2, heading: 0 }, pace(room));
    for (let leg = 0; leg < 200; leg++) {
      const angle = roll() * 2 * Math.PI;
      const push = { x: Math.sin(angle), z: Math.cos(angle), run: roll() < 0.5 };
      const places = pushing(from, push, pace(room), 30);
      for (const place of places) expect(clearance(place, room)).toBeGreaterThan(-0.001);
      const to = places.at(-1) as Place;
      // A second of pushing gets it somewhere, unless the edge of the valley is in the way.
      if (Math.max(Math.abs(to.x), Math.abs(to.z)) < 240)
        expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(2);
      from = to;
    }
  }
});

it('finds the trunk nearest to touching, also one in the next square of ground', () => {
  for (const one of things.filter((_, i) => i % 40 === 0))
    for (let eighth = 0; eighth < 8; eighth++) {
      const angle = (eighth * Math.PI) / 4;
      const [x, z] = [one.x + 2 * Math.sin(angle), one.z + 2 * Math.cos(angle)];
      const gap = (thing: (typeof things)[0]) =>
        Math.hypot(x - thing.x, z - thing.z) - thing.radius;
      const least = things.reduce((a, b) => (gap(b) < gap(a) ? b : a));
      expect(nearestTrunk(x, z, 0.5)).toEqual({
        x: least.x,
        z: least.z,
        keep: least.radius + 0.5,
      });
    }
});

it('takes a creature the whole way round, however far one tick would carry it', () => {
  const from = south(2);
  const to = walk(from, { ...NORTH, run: true }, pace(thin, 120), TICK);
  expect(clearance(to, thin)).toBeGreaterThan(-0.001);
  expect(Math.abs(to.x - from.x)).toBeGreaterThan(0.5);
});

it('starts to turn a walking creature aside before it touches', () => {
  const short = stops * tree.size + thin + turnAsideMetres / 2;
  const to = walk(south(short), NORTH, pace(thin), 0.001);
  expect(Math.abs(to.heading)).toBeCloseTo(Math.PI / 4, 1);
});

it('counts from the bark, so that a thick trunk can be nearer than a thin one whose middle is closer', () => {
  let pairs = 0;
  for (const thick of trees)
    for (const slim of trees) {
      const apart = Math.hypot(slim.x - thick.x, slim.z - thick.z);
      if (thick.size - slim.size < 0.2 || apart > 5) continue;
      // Between them, this much closer to the middle of the thin one than to that of the thick one.
      const closer = (stops * (thick.size - slim.size)) / 2;
      const share = (apart + closer) / 2 / apart;
      const x = thick.x + (slim.x - thick.x) * share;
      const z = thick.z + (slim.z - thick.z) * share;
      expect(nearestTrunk(x, z, 0.5)).toMatchObject({ x: thick.x, z: thick.z });
      pairs++;
    }
  expect(pairs).toBeGreaterThan(10);
});

it('has every tree and sapling ready to stop creatures before anyone takes a step', () => {
  expect(readyTrunks()).toBe(things.length);
});

it.each([
  ['a thin', thin],
  ['a wide', wide],
])('takes %s creature round a sapling as round a tree', (_, room) => {
  const one = saplings.find(({ x, z }) => Math.abs(x) < 100 && Math.abs(z) < 100);
  if (!one) throw new Error('no sapling');
  for (const run of [false, true]) {
    const from = { x: one.x, z: one.z - 2, heading: 0 };
    const places = pushing(from, { ...NORTH, run }, pace(room), run ? 16 : 45);
    for (const place of places) expect(clearance(place, room)).toBeGreaterThan(-0.001);
    expect((places.at(-1) as Place).z).toBeGreaterThan(one.z + 0.5);
  }
});

/** A number from 0 to 1, the same every run. */
function dice(seed: number) {
  let n = seed;
  return () => {
    n = (n * 48271) % 2147483647;
    return n / 2147483647;
  };
}

// Many made-up places, since a player who is stuck for good is real harm, and a rare trap would be hard to come by.
it('traps nobody: random bodies dropped among saplings, trees and water get away', () => {
  const roll = dice(11);
  for (let n = 0; n < 300; n++) {
    const sapling = saplings[Math.floor(roll() * saplings.length)] as (typeof saplings)[0];
    const room = thin + roll() * (tuning.trunks.mostRoomMetres - thin);
    const start = inside(
      { x: sapling.x + roll() * 4 - 2, z: sapling.z + roll() * 4 - 2, heading: 0 },
      pace(room),
    );
    expect(clearance(start, room)).toBeGreaterThan(-0.001);
    // Pushing on in one direction or another gets well away from where it began.
    const away = [0, 1, 2, 3, 4, 5, 6, 7].map((eighth) => {
      const angle = (eighth * Math.PI) / 4;
      const push = { x: Math.sin(angle), z: Math.cos(angle), run: false };
      const end = pushing(start, push, pace(room), 90).at(-1) as Place;
      return Math.hypot(end.x - start.x, end.z - start.z);
    });
    expect(Math.max(...away)).toBeGreaterThan(5);
  }
});

it('all the trunks that are within some metres of a spot are found, each as thick as it is', () => {
  for (const [x, z] of [
    [tree.x + 0.5, tree.z - 1],
    [-40, 35],
    [170, -170],
  ] as const)
    for (const metres of [1, 6, 14]) {
      const near = things
        .map((one) => ({ x: one.x, z: one.z, keep: one.radius }))
        .filter((one) => Math.hypot(one.x - x, one.z - z) - one.keep < metres);
      const byPlace = (a: Place | (typeof near)[0], b: typeof a) => a.x - b.x || a.z - b.z;
      expect(trunksNear(x, z, metres).toSorted(byPlace)).toEqual(near.toSorted(byPlace));
    }
  expect(trunksNear(tree.x, tree.z, 14).length).toBeGreaterThan(2);
});

it('a trunk that is just out of reach is not near', () => {
  // Any tree as far from the others as this one.
  const only = (metres: number) =>
    trunksNear(tree.x + 3, tree.z, metres).filter(({ x, z }) => x === tree.x && z === tree.z);
  // Worked out from the spot itself, since adding 3 m to it can round.
  const gap = Math.hypot(tree.x - (tree.x + 3), 0) - stops * tree.size;
  expect(only(gap + 0.001)).toHaveLength(1);
  expect(only(gap)).toHaveLength(0);
  expect(only(gap - 0.001)).toHaveLength(0);
});
