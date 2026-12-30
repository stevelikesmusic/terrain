import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { change, partsOf, withoutParts } from '../testing/bodies.ts';
import { strider, trundler } from '../testing/examples.ts';
import { randomDesign } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { headWidthFor, mostTailWidth, trunkAt } from './trunk.ts';

/** A straight round body without a tail: three segments, each 400 mm long and 200 mm wide, and a small head. */
const straight = change(withoutParts(trundler, 'tail'), (d) => {
  const [segment] = d.spine;
  if (!segment) return;
  d.spine = [0, 1, 2].map(() => ({ ...segment, length: 400, width: 200, depth: 100, bend: 0 }));
  for (const head of partsOf(d, 'head')) Object.assign(head, { length: 100, width: 60 });
});
const widened = (index: number) =>
  change(straight, (d) => Object.assign(d.spine[index] ?? {}, { width: 400 }));
const quarter = Math.PI / 2;

describe('the back', () => {
  test('starts at the rump, at its height, and goes forward by the length of its segments', () => {
    const { along } = trunkAt(straight, 0, 0.5);
    expect(along(0).at).toEqual({ x: 0, y: 0.5, z: 0 });
    expect(along(0.5).at.z).toBeCloseTo(0.6, 9);
    expect(along(1).at.z).toBeCloseTo(1.2, 9);
    expect(along(1).at.y).toBeCloseTo(0.5, 9);
  });

  test('points up when it is tilted by a quarter turn', () => {
    const { at, up } = trunkAt(straight, quarter, 0.5).along(1);
    expect(at.y).toBeCloseTo(1.7, 9);
    expect(at.z).toBeCloseTo(0, 9);
    expect(up.z).toBeCloseTo(-1, 9);
  });

  test('keeps every length and bend that the player gave it, however it is tilted', async () => {
    const keepsShape = (design: Design) => {
      const back = trunkAt(design, 0.4, 0).volumes.filter(({ of }) => of === 'trunk');
      let angle = 0.4;
      design.spine.forEach(({ length, bend }, i) => {
        const { from, to } = back[i] as (typeof back)[number];
        angle += (bend * Math.PI) / 180;
        expect(to.y - from.y).toBeCloseTo((Math.sin(angle) * length) / 1000, 9);
        expect(to.z - from.z).toBeCloseTo((Math.cos(angle) * length) / 1000, 9);
      });
    };
    await fc.assert(fc.property(randomDesign, keepsShape), randomRuns(50));
  });

  test('is as wide as its segments, halfway between two of them, and narrower at both ends', () => {
    const { along } = trunkAt(widened(2), 0, 0);
    expect([0, 1 / 3, 1 / 2, 2 / 3, 1].map((share) => along(share).radius)).toEqual(
      [0.07, 0.1, 0.125, 0.15, 0.14].map((radius) => expect.closeTo(radius, 9)),
    );
  });

  test('belongs to the segment ahead where two of them meet', () => {
    const bent = change(straight, (d) => Object.assign(d.spine[1] ?? {}, { bend: 30, depth: 60 }));
    const { up, tall } = trunkAt(bent, 0, 0).along(1 / 3);
    expect(tall).toBe(0.6);
    expect(up.z).toBeCloseTo(-0.5, 9);
  });

  test('is widest where its widest segment is, and nowhere beyond its ends', () => {
    const { widest, along } = trunkAt(widened(2), 0, 0);
    expect(widest(0.1, 0.2)).toBeCloseTo(0.1, 9);
    expect(widest(0.1, 0.9)).toBeCloseTo(0.15, 9);
    expect(widest(-1, 0)).toBeCloseTo(0.1, 9);
    expect(widest(along(1).at.z, 2)).toBeCloseTo(0.15, 9);
    expect(widest(2, 3)).toBe(0);
    expect(widest(-3, -2)).toBe(0);
  });
});

describe('the lowest place', () => {
  test('is the belly of a body that lies level, and less deep for a flat one', () => {
    expect(trunkAt(straight, 0, 0.5).lowest).toBeCloseTo(0.4, 9);
    const flat = change(straight, (d) => {
      for (const segment of d.spine) segment.depth = 60;
    });
    expect(trunkAt(flat, 0, 0.5).lowest).toBeCloseTo(0.44, 9);
  });

  test('is the front of a body that points down', () => {
    const { lowest, along } = trunkAt(straight, -0.5, 1);
    expect(lowest).toBeCloseTo(along(1).at.y - 0.07, 9);
  });

  test('is the base of a thick tail on a flat body, but not of a thin one', () => {
    const flatWithTail = (width: number) => {
      const design = change(strider, (d) => {
        d.spine = straight.spine.map((segment) => ({ ...segment, width: 200, depth: 60 }));
        const [first] = d.spine;
        if (first) first.width = 100;
        for (const head of partsOf(d, 'head')) Object.assign(head, { length: 60, width: 60 });
        for (const tail of partsOf(d, 'tail')) Object.assign(tail, { width, length: 600 });
      });
      return trunkAt(design, 0.6, 0);
    };
    // The rump is 35 mm in radius and 21 mm high. A tail is round, and no thicker than the rump.
    expect(flatWithTail(200).lowest).toBeCloseTo(-0.035, 9);
    expect(flatWithTail(20).lowest).toBeCloseTo(-0.021, 9);
    expect(flatWithTail(20).volumes.find(({ of }) => of === 'tail')?.fromRadius).toBe(0.01);
  });

  test('is the chin of a creature with a big head', () => {
    const bigHead = change(straight, (d) => {
      for (const head of partsOf(d, 'head')) Object.assign(head, { length: 500, width: 400 });
    });
    expect(trunkAt(bigHead, 0, 0.5).lowest).toBeCloseTo(0.5 - 0.2 * 0.9, 9);
  });
});

describe('the head and the tail', () => {
  test('a head looks ahead and is as long as the player made it, whatever the back does', () => {
    const [head] = partsOf(strider, 'head');
    const skull = trunkAt(strider, 0.7, 0).volumes.find(({ of }) => of === 'head');
    const { from, to, fromRadius } = skull as NonNullable<typeof skull>;
    expect(to.y).toBe(from.y);
    expect(to.z - from.z + fromRadius).toBeCloseTo((head?.length ?? 0) / 1000, 9);
  });

  describe('a head', () => {
    const skull = (head: object) => {
      const design = change(straight, (d) => {
        for (const part of partsOf(d, 'head')) Object.assign(part, head);
      });
      const found = trunkAt(design, 0, 0).volumes.find(({ of }) => of === 'head');
      return found as NonNullable<typeof found>;
    };

    test('is as wide as the player made it, also when that is wider than it is long', () => {
      expect(skull({ length: 300, width: 200 }).fromRadius).toBeCloseTo(0.1, 9);
      expect(skull({ length: 200, width: 500 }).fromRadius).toBeCloseTo(0.25, 9);
    });

    test('gets flatter as it gets wider than it is long, and never lower', () => {
      const height = (length: number, width: number) => {
        const { fromRadius, tall } = skull({ length, width });
        return fromRadius * 2 * tall;
      };
      expect(height(200, 200)).toBeCloseTo(0.18, 9);
      expect(height(500, 200)).toBeCloseTo(0.18, 9);
      expect(height(54, 250)).toBeCloseTo(0.135, 9);
      expect(headWidthFor(54, 0.135)).toBeCloseTo(250, 9);
      expect(headWidthFor(200, 0.09)).toBeCloseTo(100, 9);
    });

    test('has a front as small as the shorter of its two sizes', () => {
      expect(skull({ length: 200, width: 500 }).toRadius).toBeCloseTo(0.07, 9);
      expect(skull({ length: 500, width: 200 }).toRadius).toBeCloseTo(0.07, 9);
    });

    test('ends in a narrow snout when it is long, and reaches as far as a round one', () => {
      const [round, long] = ['round', 'long'].map((style) =>
        skull({ style, length: 300, width: 200 }),
      ) as [ReturnType<typeof skull>, ReturnType<typeof skull>];
      expect(round.snout).toBeCloseTo(round.toRadius, 9);
      expect(long.toRadius).toBeLessThan(round.toRadius * 0.7);
      expect([long.to.z, long.snout]).toEqual([round.to.z, round.snout]);
    });
  });

  test('a tail is as thick as the player made it, up to the end of the back that it grows from', () => {
    const root = (width: number) => {
      const design = change(strider, (d) => {
        for (const part of partsOf(d, 'tail')) part.width = width;
      });
      return trunkAt(design, 0, 2).volumes.find(({ of }) => of === 'tail')?.fromRadius ?? 0;
    };
    const most = mostTailWidth(strider);
    expect(root(most - 50)).toBeCloseTo((most - 50) / 2000, 9);
    expect(root(most)).toBeCloseTo(most / 2000, 9);
    expect(root(most + 100)).toBeLessThan((most + 2) / 2000);
  });

  test('a tail hangs down behind a body that points up, and levels out towards its tip', () => {
    const long = change(strider, (d) => {
      for (const tail of partsOf(d, 'tail')) Object.assign(tail, { length: 1200, width: 40 });
    });
    const bend = ((long.spine[0]?.bend ?? 0) * Math.PI) / 180;
    const drops = (height: number) =>
      trunkAt(long, 0.6 - bend, height)
        .volumes.filter(({ of }) => of === 'tail')
        .map(({ from, to }) => to.y - from.y);
    // Six pieces of 200 mm, each a sixth of the way closer to level.
    expect(drops(2)).toEqual(
      [5, 4, 3, 2, 1, 0].map((sixths) => expect.closeTo(-0.2 * Math.sin((0.6 * sixths) / 6), 9)),
    );
  });

  test('a tail that would sink into the ground lies on it', () => {
    const long = change(strider, (d) => {
      for (const tail of partsOf(d, 'tail')) Object.assign(tail, { length: 1200, width: 40 });
    });
    const { volumes, lowest } = trunkAt(long, 0.6, 0.2);
    const tail = volumes.filter(({ of }) => of === 'tail');
    expect(lowest).toBeGreaterThan(0);
    expect(Math.min(...tail.map(({ to, toRadius }) => to.y - toRadius))).toBeCloseTo(0, 9);
  });

  test('a tail keeps its length, goes back from the rump, narrows, and stays out of the ground', async () => {
    const hasTail = randomDesign.filter((design) => partsOf(design, 'tail').length > 0);
    const isTail = (design: Design) => {
      const { volumes, lowest } = trunkAt(design, 0.3, 0);
      const tail = volumes.filter(({ of }) => of === 'tail');
      const long = tail.reduce(
        (sum, { from, to }) => sum + Math.hypot(to.y - from.y, to.z - from.z),
        0,
      );
      expect(long).toBeCloseTo((partsOf(design, 'tail')[0]?.length ?? 0) / 1000, 6);
      expect(tail[0]?.from).toEqual(volumes[0]?.from);
      for (const { from, to, fromRadius, toRadius } of tail) {
        expect(to.z).toBeLessThanOrEqual(from.z);
        expect(toRadius).toBeLessThanOrEqual(fromRadius);
        expect(to.y - toRadius).toBeGreaterThan(Math.min(0, lowest) - 0.002);
      }
    };
    await fc.assert(fc.property(hasTail, isTail), randomRuns(50));
  });
});

describe('where the weight is', () => {
  const weight = (design: Design, tilt = 0, height = 0) => trunkAt(design, tilt, height).weightAt;

  test('in the middle of an even body, and in its widest part otherwise', () => {
    expect(weight(straight).z).toBeCloseTo(0.6, 1);
    expect(weight(widened(0)).z).toBeLessThan(0.5);
    expect(weight(widened(2)).z).toBeGreaterThan(0.7);
  });

  test('further from a flat part than from a round one', () => {
    const flatFront = change(straight, (d) => Object.assign(d.spine[2] ?? {}, { depth: 40 }));
    expect(weight(flatFront).z).toBeLessThan(weight(straight).z - 0.05);
  });

  test('a tail moves it back, and a heavy head moves it forward', () => {
    expect(weight(strider).z).toBeLessThan(weight(withoutParts(strider, 'tail')).z);
    const bigHead = change(straight, (d) => {
      for (const head of partsOf(d, 'head')) Object.assign(head, { length: 300, width: 300 });
    });
    expect(weight(bigHead).z).toBeGreaterThan(weight(straight).z + 0.1);
  });

  test('it goes up with the body, and with the front when the body is tilted', () => {
    expect(weight(straight, 0, 1).y).toBeCloseTo(1, 9);
    expect(weight(straight, 0, 1).z).toBeCloseTo(weight(straight).z, 9);
    expect(weight(straight, quarter, 0).y).toBeCloseTo(0.6, 1);
  });
});
