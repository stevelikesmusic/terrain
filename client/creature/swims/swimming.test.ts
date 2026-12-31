import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { onTheMove, type SeenBody, type SeenFoot } from '../../testing/on-the-move.ts';

const valley = theValley();
const EAST = Math.PI / 2;
const FRAME = 1 / 60;
const withLegs = (length: number) =>
  change(starter, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = length;
  });
const longTailed = change(starter, (d) => {
  for (const tail of partsOf(d, 'tail')) tail.length = 1000;
});
const legless = withoutParts(starter, 'leg', 'foot');
const LEGGED: [string, Design][] = [
  ['small', withLegs(320)],
  ['first', starter],
  ['tall', withLegs(1000)],
];
const ALL: [string, Design][] = [...LEGGED, ['long-tailed', longTailed], ['legless', legless]];

/** In the river, whose surface is at 0, facing across it. */
function inRiver(design: Design, x = 34) {
  return onTheMove(design, {
    groundAt: valley.groundAt,
    waterAt: valley.surfaceAt,
    from: { x, z: 0, heading: EAST },
  });
}
/** How far ahead of the middle of its back each foot is, in each frame. It faces east. */
const ahead = (seen: SeenBody[], foot: number) =>
  seen.map(({ feet, back }) => {
    const middle = back[Math.floor(back.length / 2)] as (typeof back)[number];
    return (feet[foot] as SeenFoot).x - middle.x;
  });
const range = (numbers: number[]) => Math.max(...numbers) - Math.min(...numbers);
const mean = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;
/** How often in a second these go up through their middle. */
const beats = (numbers: number[]) => {
  const middle = mean(numbers);
  const ups = numbers.filter((now, i) => i > 0 && now >= middle && (numbers[i - 1] ?? 0) < middle);
  return ups.length / (numbers.length * FRAME);
};
/** How alike two rhythms are: 1 is the same, and -1 the opposite. */
const alike = (a: number[], b: number[]) => {
  const [ma, mb] = [mean(a), mean(b)];
  const sum = (of: (i: number) => number) => a.reduce((all, _, i) => all + of(i), 0);
  const [da, db] = [(i: number) => (a[i] ?? 0) - ma, (i: number) => (b[i] ?? 0) - mb];
  return sum((i) => da(i) * db(i)) / Math.sqrt(sum((i) => da(i) ** 2) * sum((i) => db(i) ** 2));
};
/** How far the tip of its tail is to its left, in each frame. */
const tipAside = (seen: SeenBody[]) =>
  seen.map(({ tail, back }) => (back[0]?.z ?? 0) - (tail.at(-1)?.z ?? 0));

describe.each(LEGGED)('a %s body that strokes with its legs in turn', (_, design) => {
  test('paddles as it swims, with its left and right legs in turn', () => {
    const body = inRiver(design);
    body.go(2, EAST, true);
    const seen = body.go(3, EAST, true);
    const first = (seen[0] as SeenBody).feet;
    for (const end of ['rear', 'front']) {
      const [left, right] = ['left', 'right'].map((side) =>
        ahead(
          seen,
          first.findIndex((foot) => foot.end === end && foot.side === side),
        ),
      ) as [number[], number[]];
      expect(range(left)).toBeGreaterThan(0.1);
      expect(beats(left)).toBeGreaterThan(0.6);
      expect(beats(left)).toBeLessThan(3);
      expect(alike(left, right)).toBeLessThan(-0.6);
    }
  });

  test('takes small, slow strokes while it stays in one place', () => {
    const body = inRiver(design);
    body.go(3);
    const still = ahead(body.go(6), 0);
    body.go(2, EAST, true);
    const swims = ahead(body.go(3, EAST, true), 0);
    expect(range(still)).toBeGreaterThan(0.02);
    expect(range(still)).toBeLessThan(range(swims) * 0.7);
    expect(beats(still)).toBeLessThan(beats(swims));
  });
});

describe.each<[string, Design]>([...LEGGED, ['long-tailed', longTailed]])(
  'a %s body on legs',
  (_, design) => {
    test('keeps its feet in the water and off the bed', () => {
      const body = inRiver(design);
      for (const { feet } of [...body.go(3), ...body.go(3, EAST, true)])
        for (const { x, z, up } of feet) {
          expect(up).toBeGreaterThan(-0.01);
          expect(valley.groundAt(x, z).height + up).toBeLessThan(0);
        }
    });

    test('changes from walking to paddling and back without a jerk', () => {
      const body = inRiver(design, 20);
      const speed = body.pace.runMetresPerSecond;
      const seen = body.go(22, EAST, true);
      expect((seen.at(-1) as SeenBody).head.x).toBeGreaterThan(65);
      const isWet = ({ head }: SeenBody) => valley.waterAt(head.x, head.z) !== undefined;
      let worst = 0;
      for (const [i, now] of seen.slice(1).entries()) {
        const before = seen[i] as SeenBody;
        if (!isWet(now)) continue;
        now.feet.forEach((foot, n) => {
          const was = before.feet[n] as SeenFoot;
          const [height, wasHeight] = [foot, was].map(
            ({ x, z, up }) => valley.groundAt(x, z).height + up,
          ) as [number, number];
          worst = Math.max(worst, Math.hypot(foot.x - was.x, foot.z - was.z, height - wasHeight));
        });
      }
      // A running foot swings forward at up to about three times the speed of its body.
      expect(worst).toBeLessThan(3.2 * speed * FRAME);
    });
  },
);

test('a long tail swings from side to side, and quicker the faster it swims', () => {
  const body = inRiver(longTailed);
  body.go(3);
  const still = tipAside(body.go(8));
  body.go(2, EAST, true);
  const swims = tipAside(body.go(4, EAST, true));
  expect(range(swims)).toBeGreaterThan(0.25);
  expect(beats(swims)).toBeGreaterThan(0.7);
  expect(beats(still)).toBeLessThan(beats(swims) * 0.7);
});

test('the wave goes back along its body: the tip of its tail comes after the root', () => {
  const body = inRiver(longTailed);
  body.go(3, EAST, true);
  const seen = body.go(4, EAST, true);
  const aside = (joint: number) =>
    seen.map(({ tail, back }) => (back[0]?.z ?? 0) - (tail[joint]?.z ?? 0));
  const [root, tip] = [aside(1), aside(5)];
  const later = 6;
  const behind = alike(root.slice(0, -later), tip.slice(later));
  const before = alike(root.slice(later), tip.slice(0, -later));
  expect(behind).toBeGreaterThan(before);
});

describe.each(ALL)('a %s body', (_, design) => {
  test('keeps its head above the surface, in one place and as it swims', () => {
    const body = inRiver(design);
    body.go(1);
    for (const { head } of [...body.go(4), ...body.go(3, EAST, false), ...body.go(3, EAST, true)])
      expect(head.y).toBeGreaterThan(0.02);
  });

  test('bobs slowly while it stays in one place', () => {
    const body = inRiver(design);
    body.go(2);
    const heights = body.go(8).map(({ back }) => mean(back.map(({ y }) => y)));
    expect(range(heights)).toBeGreaterThan(0.01);
    expect(range(heights)).toBeLessThan(0.1);
    expect(beats(heights)).toBeLessThan(0.6);
  });
});

/** The most that the step of one of these points changes from one frame to the next, in metres: how much it jerks. */
const jerk = (seen: SeenBody[], points: (body: SeenBody) => { x: number; z: number }[]) => {
  const all = seen.map(points);
  let worst = 0;
  for (let i = 2; i < all.length; i++)
    all[i]?.forEach((now, n) => {
      const [was, before] = [all[i - 1]?.[n], all[i - 2]?.[n]];
      if (!was || !before) return;
      const change = Math.hypot(now.x - 2 * was.x + before.x, now.z - 2 * was.z + before.z);
      worst = Math.max(worst, change);
    });
  return worst;
};
const veryLongTailed = change(starter, (d) => {
  for (const tail of partsOf(d, 'tail')) tail.length = 2000;
});
/** On its rear legs alone, which are folded low, with a long tail to balance it. */
const twoLegged = change(longTailed, (d) => {
  const [, front] = partsOf(d, 'leg');
  d.parts = d.parts.filter(({ id, on }) => id !== front?.id && on !== front?.id);
});

test.each<[string, Design]>([
  ['first', starter],
  ['tall', withLegs(1000)],
  ['very long-tailed', veryLongTailed],
])('a %s body that starts, turns straight round and stops does not jerk', (_, design) => {
  const body = inRiver(design);
  const seen = [
    ...body.go(2),
    ...body.go(2, EAST, true),
    ...body.go(2, -EAST, true),
    ...body.go(2),
  ];
  expect(jerk(seen, ({ feet }) => feet)).toBeLessThan(0.06);
  expect(jerk(seen, ({ tail }) => tail)).toBeLessThan(0.06);
});

test('the feet of a two-legged body stay on their way as it swims on', () => {
  const body = inRiver(twoLegged);
  body.go(2, EAST, true);
  expect(jerk(body.go(5, EAST, true), ({ feet }) => feet)).toBeLessThan(0.03);
});
