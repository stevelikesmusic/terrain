import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { sizeOf } from '@terrain/shared/movement/body-size.ts';
import { browseInReach, type Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import { mouthAhead } from '@terrain/shared/movement/mouth-ahead.ts';
import { mouthTop } from '@terrain/shared/movement/mouth-top.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { boughOf, boughs } from '@terrain/shared/world/boughs.ts';
import { browseSpot } from '@terrain/shared/world/browse.ts';
import { plantsOf } from '@terrain/shared/world/plants.ts';
import { saplingsOf } from '@terrain/shared/world/saplings.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { leavesAt } from '../needs/browse.ts';
import { drawnLeaves } from '../../scripts/leaves/drawn-leaves.ts';
import { different, eightLegs, tall } from '../testing/moving/different.ts';
import type { Point } from '../../scripts/leaves/models.ts';
import { atAge } from './at-age.ts';
import { quickStanding } from './standing.ts';
import { Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const ground = (x: number, z: number) => theValley().groundAt(x, z).height;
/** A mouth is in the leaves when its tip is this close to one, in metres. Most are far closer; deep in a plant some are not. */
const IN = 0.31;

const mouthOf = (design: Design): Mouth => {
  const { ahead, room } = sizeOf(design, tuning.trunks);
  return {
    metres: ahead + room + tuning.eating.reachMetres,
    top: mouthTop(design),
    ahead: mouthAhead(design),
  };
};

/** One plant to eat from: where it is, and its drawn leaves, out in the valley. */
function plant(of: 'tree' | 'sapling' | 'shrub' | 'fern', at: number, onBough = false) {
  const spot = onBough ? boughOf(at) : browseSpot(of, at);
  if (!spot) throw new Error('No such plant');
  const valley = theValley();
  const grown =
    of === 'sapling'
      ? saplingsOf(valley)[at]
      : of === 'tree' || of === 'shrub' || of === 'fern'
        ? plantsOf(valley, of)[at]
        : undefined;
  if (!grown) throw new Error('No such plant');
  const bough = onBough ? boughs().find((one) => one.at === at) : undefined;
  const turn = bough ? Math.atan2(-bough.way.z, bough.way.x) : grown.turn * 2 * Math.PI;
  const size = bough ? 1 : grown.size;
  const lift = bough?.low ?? 0;
  const leafy = bough
    ? ('bough' as const)
    : of === 'tree' || of === 'sapling'
      ? (`${of}${grown.shape}` as 'tree0')
      : of;
  const leaves = (['high', 'low'] as const).map((quality) =>
    drawnLeaves(leafy, quality).map(
      ([x, y, z]): Point => [
        spot.x + (x * Math.cos(turn) + z * Math.sin(turn)) * size,
        ground(spot.x, spot.z) + lift + y * size,
        spot.z + (z * Math.cos(turn) - x * Math.sin(turn)) * size,
      ],
    ),
  );
  return { of, at, spot, leaves };
}

/** How much the ground rises for each metre here. */
const steep = (x: number, z: number) => {
  const { slope } = theValley().groundAt(x, z);
  return Math.hypot(slope.x, slope.z);
};

/** Saplings of each shape, low plants and a low branch: some of the first of each in the valley. */
const PLANTS = [
  ...[0, 1].flatMap((shape) =>
    saplingsOf(theValley())
      .map((sapling, at) => ({ sapling, at }))
      .filter(({ sapling }) => sapling.shape === shape && sapling.size < 0.34)
      .slice(0, 2)
      .map(({ at }) => ['sapling', at] as const),
  ),
  ['shrub', 0] as const,
  ['shrub', 1] as const,
  ['fern', 0] as const,
  ...boughs()
    .filter(({ low, x, z }) => low < 1.35 && steep(x, z) < 0.08)
    .slice(0, 2)
    .map(({ at }) => ['tree', at, true] as const),
  // Low branches on a slope, where the ground under the creature isn't that under the tree.
  ...boughs()
    .filter(({ low, x, z }) => low < 1.35 && steep(x, z) > 0.25)
    .slice(0, 2)
    .map(({ at }) => ['tree', at, true] as const),
];

/** The places on a straight way to the plant at which the button shows, from the first. */
function showing({ of, at, spot }: ReturnType<typeof plant>, mouth: Mouth, from: number) {
  const places: Place[] = [];
  for (let away = 8; away > 0; away -= 0.05) {
    const heading = from + Math.PI;
    const place = { x: spot.x + Math.sin(from) * away, z: spot.z + Math.cos(from) * away, heading };
    if (browseInReach(of, place, mouth, (one) => one === at) === at) places.push(place);
  }
  return places;
}

/**
 * How far behind the edge of the leaves the eyes are, for someone who looks from the side, on the setting where that is
 * further. Only leaves near the head count: those far to the side are not what hides it.
 */
function behindLeaves(food: ReturnType<typeof plant>, place: Place, eye: Vector3) {
  const [x, z] = [Math.sin(place.heading), Math.cos(place.heading)];
  const along = (u: number, w: number) => (u - place.x) * x + (w - place.z) * z;
  return Math.max(
    ...food.leaves.map((leaves) => {
      let edge = Number.POSITIVE_INFINITY;
      for (const [u, v, w] of leaves) {
        const beside = Math.abs((u - eye.x) * z - (w - eye.z) * x);
        if (Math.abs(v - eye.y) > 0.06 || beside > 0.4 || along(u, w) <= 0) continue;
        edge = Math.min(edge, along(u, w));
      }
      return along(eye.x, eye.z) - edge;
    }),
  );
}

/** How far the mouth is from the leaves, on the setting where that is further, and how the neck is held. */
function eating(design: Design, food: ReturnType<typeof plant>, place: Place, mouth: Mouth) {
  const stroll = new Stroll(quickStanding(design), { random: () => 0.5, calm: true });
  const mind = { eats: true, food: leavesAt({ of: food.of, at: food.at }, place, mouth) };
  for (let i = 0; i < 4 / FRAME; i++)
    stroll.go(FRAME, place, (x, z) => ({ height: ground(x, z) }), mind);
  const head = stroll.volumes.find(({ of }) => of === 'head');
  const neck = stroll.volumes.filter(({ of }) => of === 'trunk').at(-1);
  if (!head || !neck) throw new Error('It has no head');
  const { x, y, z } = new Vector3(head.to.x, head.to.y, head.to.z)
    .applyQuaternion(stroll.turn)
    .add(stroll.at);
  const nose = [x, y, z] as const;
  const away = food.leaves.map((leaves) =>
    leaves.reduce(
      (least, [u, v, w]) => Math.min(least, Math.hypot(u - nose[0], v - nose[1], w - nose[2])),
      Number.POSITIVE_INFINITY,
    ),
  );
  const eye = new Vector3(head.from.x, head.from.y, head.from.z)
    .lerp(new Vector3(head.to.x, head.to.y, head.to.z), 0.55)
    .applyQuaternion(stroll.turn)
    .add(stroll.at);
  return { away: Math.max(...away), neck: neck.to.z, buried: behindLeaves(food, place, eye) };
}

const baby = (design: Design) =>
  atAge(design, { stage: 'baby', isProtected: true, size: 0.4, pace: 1, isOver: false });

describe.each([
  ['the first creature', starter],
  ['the tall one', tall],
  ['Strider', strider],
  ['one on two legs', different[14] as Design],
  ['one on eight legs', eightLegs],
  ['one without legs', different[5] as Design],
  ['a baby Strider', baby(strider)],
])('%s', (_, design) => {
  const mouth = mouthOf(design);
  const resting = new Stroll(quickStanding(design), { random: () => 0.5, calm: true });
  resting.go(FRAME, { x: 0, z: 0, heading: 0 }, () => ({ height: 0 }));
  const restNeck = resting.volumes.filter(({ of }) => of === 'trunk').at(-1)?.to.z as number;

  test('has its mouth in the leaves wherever the button lets it eat', () => {
    let meals = 0;
    for (const [of, at, onBough] of PLANTS) {
      const food = plant(of, at, onBough);
      const places = showing(food, mouth, 1);
      // Where the button first shows, a little further on, and where it last does.
      for (const place of [places[0], places[6], places.at(-1)]) {
        if (!place) continue;
        meals++;
        const { away, neck } = eating(design, food, place, mouth);
        expect(away, `${of} ${at}`).toBeLessThan(IN);
        // The neck reaches forward as well as up, and never back over the body.
        expect(neck, `${of} ${at}`).toBeGreaterThan(restNeck - 0.2);
      }
    }
    expect(meals).toBeGreaterThan(0);
  });
});

describe('the head stays in view where a player would stop, as the button first shows', () => {
  test.each([
    ['the first creature', starter, 'sapling'],
    ['the tall one', tall, 'sapling'],
    ['the tall one', tall, 'tree'],
    ['Strider', strider, 'tree'],
  ])('%s, at its food', (_, design, kind) => {
    const mouth = mouthOf(design);
    const buried: number[] = [];
    for (const [of, at, onBough] of PLANTS) {
      if (of !== kind) continue;
      const food = plant(of, at, onBough);
      for (const from of [0, 2, 4]) {
        const [place] = showing(food, mouth, from);
        if (place) buried.push(eating(design, food, place, mouth).buried);
      }
    }
    // A crown is uneven, so from some sides a lump of it is nearer than what the mouth goes to. Most meals show the eyes.
    const inView = buried.filter((metres) => metres < 0.1).length;
    expect(inView / buried.length).toBeGreaterThan(0.7);
  });
});

describe('a creature that stops with its nose about at the leaves, a little turned', () => {
  test.each([
    ['the tall one', tall, 'tree'],
    ['Strider', strider, 'tree'],
    ['the first creature', starter, 'sapling'],
    ['the first creature, at a shrub', starter, 'shrub'],
  ])('%s mostly gets leaves, not grass', (_, design, kind) => {
    const mouth = mouthOf(design);
    let [stops, meals] = [0, 0];
    for (const [of, at, onBough] of PLANTS) {
      if (of !== kind) continue;
      const food = plant(of, at, onBough);
      for (const from of [0, 2, 4]) {
        const heading = from + Math.PI;
        const [ahead, aside] = [Math.sin(heading), Math.cos(heading)];
        // How far short of the middle of the plant its first leaves are on the way there, on both settings and no higher
        // than the mouth gets.
        const edge = Math.min(
          ...food.leaves.map((leaves) => {
            let furthest = 0;
            for (const [u, v, w] of leaves) {
              const [dx, dz] = [u - food.spot.x, w - food.spot.z];
              const high = v - ground(food.spot.x, food.spot.z);
              if (high < 0.15 || high > mouth.top || Math.abs(dx * aside - dz * ahead) > 0.1)
                continue;
              furthest = Math.max(furthest, -(dx * ahead + dz * aside));
            }
            return furthest;
          }),
        );
        // With the nose from 30 cm short of them to half a metre in, up to 20 degrees off.
        for (const past of [-0.3, -0.1, 0.1, 0.3, 0.5])
          for (const turn of [-0.35, -0.15, 0.15, 0.35]) {
            stops++;
            const back = edge + mouth.ahead - past;
            const place = {
              x: food.spot.x - ahead * back,
              z: food.spot.z - aside * back,
              heading: heading + turn,
            };
            if (browseInReach(of, place, mouth, (one) => one === at) === at) meals++;
          }
      }
    }
    // Not all: a step short of the leaves there is nothing to eat.
    expect(meals / stops).toBeGreaterThan(0.65);
  });
});

describe('a meal of leaves starts and ends gently', () => {
  test.each([
    ['the first creature', starter],
    ['the tall one', tall],
    ['Strider', strider],
  ])('%s does not jerk its head', (_, design) => {
    const stroll = new Stroll(quickStanding(design), { random: () => 0.5, calm: true });
    const place = { x: 0, z: 0, heading: 0 };
    const flat = () => ({ height: 0 });
    const nose = () => stroll.volumes.find(({ of }) => of === 'head')?.to ?? { x: 0, y: 0, z: 0 };
    /** How fast the nose moves in the first frame with this in mind, in metres a second. */
    const starts = (mind: Parameters<Stroll['go']>[3]) => {
      const before = nose();
      stroll.go(FRAME, place, flat, mind);
      const now = nose();
      return Math.hypot(now.x - before.x, now.y - before.y, now.z - before.z) / FRAME;
    };
    const leaves = { eats: true, food: { x: 0.4, z: 0.6, up: mouthTop(design), stays: true } };
    for (let i = 0; i < 2 / FRAME; i++) stroll.go(FRAME, place, flat, {});
    expect(starts(leaves)).toBeLessThan(0.35);
    for (let i = 0; i < 4 / FRAME; i++) stroll.go(FRAME, place, flat, leaves);
    expect(starts({})).toBeLessThan(0.35);
  });
});

describe('the button', () => {
  test.each([
    ['the first creature', starter],
    ['the tall one', tall],
    ['Strider', strider],
  ])(
    'is easy to get for %s: it shows over a good stretch of the way to a plant it reaches',
    (_, design) => {
      const mouth = mouthOf(design);
      for (const [of, at, onBough] of PLANTS) {
        const food = plant(of, at, onBough);
        // Not one whose lowest leaves are only just within reach: there are few of them to find.
        const low = (onBough ? boughOf(at) : food.spot)?.low ?? 0;
        // Nor one on a slope, where the leaves are higher from below than the plant's own ground says.
        if (low > mouth.top - 0.1 || steep(food.spot.x, food.spot.z) > 0.15) continue;
        for (const from of [0, 2, 4]) {
          // Some 40 cm of walking or more, whichever side it comes from.
          expect(showing(food, mouth, from).length, `${of} ${at} from ${from}`).toBeGreaterThan(7);
        }
      }
    },
  );
});
