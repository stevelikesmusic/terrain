import type { Design, Part } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { stanceOf } from '@terrain/shared/movement/stance.ts';
import { change, partsOf, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { crowdedLegs, randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { touching } from './overlap.ts';
import type { Point } from '@terrain/shared/movement/point.ts';
import { quickStanding, type StandingBody, standing } from './standing.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const lowest = ({ from, to, fromRadius, toRadius, tall }: Volume) =>
  Math.min(from.y - fromRadius * tall, to.y - toRadius * tall);
const trunkOf = (body: StandingBody) => body.volumes.filter(({ of }) => of === 'trunk');
const legLengths = (lengths: number[]) =>
  change(trundler, (d) => {
    partsOf(d, 'leg').forEach((leg, i) => {
      leg.length = lengths[i] ?? leg.length;
    });
  });

/** A body that lies on its belly with four pairs of weak legs. A knee of one used to reach into the ground. */
function lyingOnWeakLegs(): Design {
  const [leg] = partsOf(trundler, 'leg');
  const [foot] = partsOf(trundler, 'foot');
  // Length, width, depth and bend.
  const spine = [
    [125, 315, 100, 13],
    [266, 150, 148, -4],
    [282, 322, 75, 0],
    [261, 189, 111, -40],
    [209, 375, 64, -5],
    [127, 284, 68, -8],
    [188, 185, 66, -39],
    [166, 157, 136, 7],
    [189, 211, 83, 24],
    [259, 281, 60, -28],
    [125, 265, 60, -5],
  ] as const;
  // Along, around, length, width and knee, and then the length and width of its foot.
  const legs = [
    [0, 141, 918, 304, 36, 54, 235],
    [14, 63, 707, 174, 68, 36, 106],
    [25, 62, 634, 210, 33, 302, 357],
    [37, 84, 719, 211, 34, 100, 136],
  ] as const;
  return change(withoutParts(starter, 'leg', 'foot'), (d) => {
    for (const head of partsOf(d, 'head')) Object.assign(head, { length: 600, width: 245 });
    for (const tail of partsOf(d, 'tail')) Object.assign(tail, { length: 598, width: 374 });
    d.spine = spine.map(([length, width, depth, bend]) => ({
      length,
      width,
      depth,
      bend,
      hardness: 30,
    }));
    legs.forEach(([along, around, length, width, knee, footLength, footWidth], i) => {
      const id = 50 + i;
      d.parts.push(
        { ...leg, id, along, around, length, width, knee } as Part,
        { ...foot, id: id + 10, on: id, length: footLength, width: footWidth } as Part,
      );
    });
  });
}

/** Random designs, and how they stand. */
async function some(designs: fc.Arbitrary<Design>, runs: fc.Parameters<[Design]>) {
  const all: { design: Design; body: StandingBody }[] = [];
  const keep = (design: Design) => void all.push({ design, body: standing(design) });
  await fc.assert(fc.property(designs, keep), runs);
  return all;
}
/** New ones in every run. The tests share them, since standing takes time. */
const ordinary = await some(randomDesign, randomRuns(500));
const crowded = await some(crowdedLegs, randomRuns(500));

function everyBody(check: (body: StandingBody, design: Design) => void) {
  for (const { design, body } of [...ordinary, ...crowded]) {
    try {
      check(body, design);
    } catch (cause) {
      throw new Error(`This design does not stand well: ${JSON.stringify(design)}`, { cause });
    }
  }
}

describe('what carries a body', () => {
  test.each([
    ['two legs', strider, 'legs'],
    ['six legs', trundler, 'legs'],
    ['no legs', ribbon, 'belly'],
    ['legs too short to reach the ground', legLengths([100, 100, 100]), 'belly'],
    ['long legs', legLengths([1000, 1000, 1000]), 'legs'],
  ] as const)('a creature with %s', (_, design, carriedBy) => {
    expect(standing(design).carriedBy).toBe(carriedBy);
  });

  test('a body on its legs keeps its belly off the ground and its weight between its feet', () => {
    let seen = 0;
    everyBody((body) => {
      if (body.carriedBy !== 'legs') return;
      seen++;
      const reach = body.volumes
        .filter((volume) => volume.of === 'foot' && lowest(volume) < 0.002)
        .flatMap(({ from, to, fromRadius, toRadius }) => [
          Math.min(from.z - fromRadius, to.z - toRadius),
          Math.max(from.z + fromRadius, to.z + toRadius),
        ]);
      expect(body.weightAt.z).toBeGreaterThanOrEqual(Math.min(...reach));
      expect(body.weightAt.z).toBeLessThanOrEqual(Math.max(...reach));
      expect(Math.min(...trunkOf(body).map(lowest))).toBeGreaterThan(0);
    });
    expect(seen).toBeGreaterThan(0);
  });

  test('a body without legs that can carry it lies on the ground', () => {
    let seen = 0;
    everyBody((body) => {
      if (body.carriedBy !== 'belly') return;
      seen++;
      expect(Math.min(...body.volumes.map(lowest))).toBeCloseTo(0, 3);
    });
    expect(seen).toBeGreaterThan(0);
  });
});

describe('the drawing and the server', () => {
  test('agree on which legs carry a body, and which bodies lie down', () => {
    everyBody(({ carriedBy, legs }, design) => {
      const stance = stanceOf(design);
      expect(carriedBy).toBe(stance.carriedBy);
      if (stance.carriedBy === 'belly') return;
      const down = legs.filter(({ onGround, side }) => onGround && side === 'left');
      expect(down.map(({ id }) => id).toSorted()).toEqual(stance.legs.toSorted());
    });
  });
});

describe('legs', () => {
  test('legs keep the length that the player gave them, and bend at the knee', () => {
    everyBody(({ legs }, design) => {
      for (const { id, hip, knee, ankle } of legs) {
        const leg = partsOf(design, 'leg').find((part) => part.id === id);
        const [length, share] = [(leg?.length ?? 0) / 1000, (leg?.knee ?? 0) / 100];
        expect(apart(hip, knee)).toBeCloseTo(length * share, 6);
        expect(apart(knee, ankle)).toBeCloseTo(length * (1 - share), 6);
        expect(apart(hip, ankle)).toBeLessThan(length * 0.99);
      }
    });
  });

  test('a foot is as long and as wide as the player made it, even when it is wider than long', () => {
    let wide = 0;
    everyBody(({ volumes }, design) => {
      for (const { from, to, fromRadius, of, limb } of volumes) {
        const leg = partsOf(design, 'leg').find(({ id }) => limb?.startsWith(`${id} `));
        const foot = of === 'foot' && partsOf(design, 'foot').find(({ on }) => on === leg?.id);
        if (!foot) continue;
        if (foot.width > foot.length) wide++;
        expect(Math.abs(to.x - from.x) + 2 * fromRadius).toBeCloseTo(foot.width / 1000, 6);
        expect(Math.abs(to.z - from.z) + 2 * fromRadius).toBeCloseTo(foot.length / 1000, 6);
      }
    });
    expect(wide).toBeGreaterThan(0);
  });

  test('a body leans so that legs of different lengths all stand on the ground', () => {
    const { legs } = standing(withoutPair(legLengths([700, 0, 450]), 1));
    expect(legs.map(({ onGround }) => onGround)).toEqual([true, true, true, true]);
  });

  test('a leg far shorter than the others hangs, and the others carry the body', () => {
    const body = standing(legLengths([900, 150, 900]));
    const middle = partsOf(trundler, 'leg')[1]?.id;
    expect(body.carriedBy).toBe('legs');
    for (const { id, onGround } of body.legs) expect(onGround).toBe(id !== middle);
  });

  test('a pair of legs is the same on both sides, with the right one on the right', () => {
    everyBody(({ legs }) => {
      const right = legs.filter(({ side }) => side === 'right');
      const left = legs.filter(({ side }) => side === 'left');
      expect(left).toHaveLength(right.length);
      right.forEach((leg, i) => {
        // It looks along +z with +y up, so its right is towards -x.
        expect(leg.ankle.x).toBeLessThan(0);
        expect(left[i]?.ankle).toEqual({ ...leg.ankle, x: -leg.ankle.x });
      });
    });
  });
});

describe('parts of a body', () => {
  test('a knee of a weak leg does not reach into the ground', () => {
    const body = standing(lyingOnWeakLegs());
    expect(body.carriedBy).toBe('belly');
    expect(Math.min(...body.volumes.map(lowest))).toBeCloseTo(0, 3);
  });

  test('nothing sinks into the ground while a body is being shaped either', async () => {
    const isAbove = (design: Design) => {
      expect(Math.min(...quickStanding(design).volumes.map(lowest))).toBeGreaterThan(-0.0005);
    };
    await fc.assert(fc.property(randomDesign, isAbove), randomRuns(1000));
    await fc.assert(fc.property(crowdedLegs, isAbove), randomRuns(1000));
  });

  test('nothing sinks into the ground', () => {
    everyBody(({ volumes }) => {
      expect(Math.min(...volumes.map(lowest))).toBeGreaterThan(-0.002);
    });
  });

  // TODO(A1, walking): none at all. These are mostly tiny legs between huge ones.
  // Always the same bodies: a share of new ones would go over the limit by luck. Of 100,000 crowded bodies 6.0%
  // touch, and of 20,000 ordinary ones 2.7%.
  test.each([
    ['ordinary bodies', randomDesign, 0.05],
    ['bodies with legs as close as allowed', crowdedLegs, 0.08],
  ])('in nearly all %s, no leg reaches more than 20 mm into anything', async (_, designs, most) => {
    const all = await some(designs, { ...randomRuns(500), seed: 1 });
    const touch = all.filter(({ body }) => touching(body.volumes).length > 0);
    expect(touch.length / all.length).toBeLessThanOrEqual(most);
  });

  test('the back keeps the bends that the player gave it', () => {
    everyBody((body, design) => {
      const slope = trunkOf(body).map(({ from, to }) => Math.atan2(to.y - from.y, to.z - from.z));
      design.spine.slice(1).forEach(({ bend }, i) => {
        const turn = (slope[i + 1] ?? 0) - (slope[i] ?? 0);
        expect(Math.atan2(Math.sin(turn), Math.cos(turn))).toBeCloseTo((bend * Math.PI) / 180, 6);
      });
    });
  });

  test('a creature looks ahead, whatever its neck does', () => {
    everyBody(({ volumes }) => {
      const head = volumes.find(({ of }) => of === 'head') as Volume;
      expect(head.to.z).toBeGreaterThan(head.from.z);
    });
  });

  test('a creature without a tail stands too', () => {
    const { carriedBy, volumes } = standing(withoutParts(strider, 'tail'));
    expect(carriedBy).toBe('legs');
    expect(volumes.some(({ of }) => of === 'tail')).toBe(false);
  });
});

function withoutPair(design: Design, index: number) {
  return change(design, (d) => {
    const gone = partsOf(d, 'leg')[index]?.id;
    d.parts = d.parts.filter(({ id, on }) => id !== gone && on !== gone);
  });
}
