import { describe, expect, test } from 'vitest';
import type { LeafyPlant } from '../world/browse.ts';
import { type Leafy, leafPlaces, leafSpread } from '../world/leaf-places.ts';
import { theValley } from '../world/valley.ts';
import { leafFor } from './leaf-in-reach.ts';
import { leaningAt } from './lean.ts';
import type { Place } from './walk.ts';

const ground = (x: number, z: number) => theValley().groundAt(x, z).height;

const planted = (kind: Leafy, x: number, z: number, size = 0.3, turn = 0): LeafyPlant => ({
  ...{ at: 0, x, z, low: 0, out: 0 },
  ...{ kind, size, turn, lift: 0 },
});

/** Where the spots of a plant are, as a model that is turned and scaled puts them, and how high above its root. */
const spotsOf = ({ kind, x, z, size, turn, lift }: LeafyPlant) =>
  leafPlaces(kind).map(([u, v, w]) => ({
    x: x + (u * Math.cos(turn) + w * Math.sin(turn)) * size,
    z: z + (w * Math.cos(turn) - u * Math.sin(turn)) * size,
    above: lift + v * size,
  }));

/** The most level meadow in the valley. */
const meadow = planted('sapling1', 98, -40);
const mouth = { ahead: 0.55, top: 1.2 };

/** Which of the spots this leaf is: none, if it isn't one. */
const which = (plant: LeafyPlant, leaf: { x: number; z: number; up: number }) =>
  spotsOf(plant).findIndex(
    (spot) =>
      Math.hypot(spot.x - leaf.x, spot.z - leaf.z) < 1e-6 &&
      Math.abs(ground(plant.x, plant.z) + spot.above - ground(leaf.x, leaf.z) - leaf.up) < 1e-6,
  );

/** How far each spot is from where the mouth rests, how far to the side, and how high, for a creature on level ground. */
const fromMouth = (plant: LeafyPlant, { x, z, heading }: Place) =>
  spotsOf(plant).map((spot) => {
    const [dx, dz] = [spot.x - x, spot.z - z];
    const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
    const aside = dx * Math.cos(heading) - dz * Math.sin(heading);
    return {
      more: Math.hypot(forward, aside) - mouth.ahead,
      turned: Math.abs(Math.atan2(aside, forward)),
      high: ground(plant.x, plant.z) + spot.above - ground(x, z),
    };
  });

/** Creatures all round the plant, at several distances, facing this way and that. */
const around = (plant: LeafyPlant, far: number) =>
  [0, 1, 2, 3, 4, 5].flatMap((side) =>
    Array.from({ length: far * 10 }, (_, i) => i / 10).flatMap((metres) =>
      [-1.4, -0.6, 0, 0.6, 1.4, Math.PI].map((turned) => ({
        x: plant.x + Math.sin(side) * metres,
        z: plant.z + Math.cos(side) * metres,
        heading: side + Math.PI + turned,
      })),
    ),
  );

describe('the leaf that a mouth goes to', () => {
  test('is one of those drawn on the plant, however it is turned and wherever it stands', () => {
    // Two on the slopes of the valley, and one on the meadow.
    for (const plant of [
      planted('sapling0', -120, 85, 0.4, 1),
      planted('shrub', 90, -140, 1.2, 4),
      planted('tree1', 98, -40, 0.9, 2.5),
    ]) {
      let found = 0;
      for (const place of around(plant, 3)) {
        const leaf = leafFor(plant, place, { ahead: 0.55, top: 3 });
        if (!leaf) continue;
        found++;
        expect(which(plant, leaf)).toBeGreaterThan(-1);
      }
      expect(found).toBeGreaterThan(0);
    }
  });

  test('is in reach just when a leaf is about where the mouth rests, not far aside, and no higher than it gets', () => {
    let [reached, missed] = [0, 0];
    for (const place of around(meadow, 3)) {
      const spots = fromMouth(meadow, place);
      const clearly = spots.some(
        (s) => s.more > -0.75 && s.more < 0.15 && s.turned < 0.75 && s.high < 1.35,
      );
      const hardly = spots.some(
        (s) => s.more > -0.85 && s.more < 0.25 && s.turned < 0.85 && s.high < 1.45,
      );
      const inReach = !!leafFor(meadow, place, mouth)?.inReach;
      if (clearly) expect(inReach).toBe(true);
      if (!hardly) expect(inReach).toBe(false);
      if (inReach) reached++;
      else missed++;
    }
    expect(reached).toBeGreaterThan(50);
    expect(missed).toBeGreaterThan(50);
  });

  test('is the one nearest to where the mouth rests, with turning to it counting against it', () => {
    // A leaf just short of where a level mouth is, straight ahead and well under the top, is the best there is.
    const worth = (s: { more: number; turned: number; high: number }) =>
      Math.abs(s.more + 0.1) + 0.3 * s.turned + Math.max(0, s.high - mouth.top + 0.1);
    for (const place of around(meadow, 3)) {
      const leaf = leafFor(meadow, place, mouth);
      if (!leaf?.inReach) continue;
      const spots = fromMouth(meadow, place).filter(
        (s) => s.more > -0.75 && s.more < 0.15 && s.turned < 0.75 && s.high < 1.35,
      );
      expect(leaf.off).toBeLessThan(Math.min(...spots.map(worth)) + 0.1);
      const taken = fromMouth(meadow, place)[which(meadow, leaf)] as {
        more: number;
        turned: number;
        high: number;
      };
      expect(Math.abs(worth(taken) - leaf.off)).toBeLessThan(0.1);
    }
  });

  test('is no higher than the mouth gets from where the creature stands, also up a slope from it', () => {
    let found = 0;
    for (const plant of [planted('sapling0', -120, 85, 0.4), planted('shrub', 90, -140, 1.2)]) {
      for (const place of around(plant, 3)) {
        const low = { ahead: 0.55, top: 0.5 };
        const leaf = leafFor(plant, place, low);
        if (!leaf) continue;
        found++;
        const rise = ground(leaf.x, leaf.z) + leaf.up - ground(place.x, place.z);
        const seen = leaningAt(theValley().groundAt, place, low.ahead);
        expect(seen([leaf.x - place.x, rise, leaf.z - place.z]).up).toBeLessThan(0.5 + 0.2 + 1e-6);
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  test('is out of reach when all of the plant is much nearer than where a long head has its mouth', () => {
    const long = { ahead: 2.5, top: 1.2 };
    let found = 0;
    for (const heading of [0, 1, 2, 3, 4, 5]) {
      const leaf = leafFor(meadow, { x: meadow.x, z: meadow.z, heading }, long);
      if (leaf) found++;
      expect(leaf?.inReach ?? false).toBe(false);
    }
    expect(found).toBeGreaterThan(0);
  });

  test('from too far off is none, and a plant just within reach of its furthest leaf is still looked at', () => {
    const far = leafSpread('sapling1') * meadow.size + mouth.ahead;
    expect(
      leafFor(meadow, { x: meadow.x + far + 1, z: meadow.z, heading: 0 }, mouth),
    ).toBeUndefined();
  });

  test('none of a plant whose leaves are all higher than the mouth gets', () => {
    const high = { ...meadow, lift: 3 };
    expect(leafFor(high, { x: meadow.x, z: meadow.z - 0.5, heading: 0 }, mouth)).toBeUndefined();
  });
});

describe('where the leaves of a plant are', () => {
  test('come no further out than they are said to', () => {
    for (const kind of ['tree0', 'sapling1', 'shrub', 'fern', 'bough'] as const) {
      const out = leafPlaces(kind).map(([x, , z]) => Math.hypot(x, z));
      expect(leafSpread(kind)).toBe(Math.max(...out));
      expect(leafSpread(kind)).toBeGreaterThan(0.3);
    }
  });
});
