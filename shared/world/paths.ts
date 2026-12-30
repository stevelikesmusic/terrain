import type { Plant } from './plants.ts';
import type { theValley } from './valley.ts';

/** Dirt paths are only how the ground looks: nothing in the rules knows of them. */

export interface Step {
  x: number;
  z: number;
}

type Valley = ReturnType<typeof theValley>;

/** Places each path goes by, from its start to its end. */
const WAYS: [number, number][][] = [
  // Along the river, a little back from its western bank.
  [
    [6, -200],
    [4, -150],
    [4, -100],
    [10, -55],
    [12, -20],
    [14, 0],
    [8, 35],
    [16, 70],
    [14, 110],
    [12, 165],
    [10, 210],
  ],
  // From where players start, up into the forest to the south.
  [
    [12, 2],
    [2, 6],
    [-14, 22],
    [-34, 50],
    [-62, 58],
    [-90, 48],
    [-118, 72],
    [-148, 108],
    [-182, 102],
  ],
  // And to the north.
  [
    [12, -20],
    [-6, -34],
    [-30, -40],
    [-46, -68],
    [-78, -88],
    [-86, -124],
    [-118, -156],
  ],
];

/** About how far apart the steps of a path are, in metres. */
const STRIDE = 0.8;
/** How far a path keeps from the bark of a trunk. */
const PAST = 0.9;

/** A smooth curve through the places, as steps about a stride apart. */
function curve(way: readonly [number, number][]): Step[] {
  const at = (i: number) => way[Math.min(way.length - 1, Math.max(0, i))] as [number, number];
  return way.slice(1).flatMap((to, i) => {
    const [a, b, c, d] = [at(i - 1), at(i), to, at(i + 2)];
    const steps = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / STRIDE);
    return Array.from({ length: i === 0 ? steps + 1 : steps }, (_, n) => {
      const t = (i === 0 ? n : n + 1) / steps;
      const part = (k: 0 | 1) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      return { x: part(0), z: part(1) };
    });
  });
}

/** Sways the path to each side as it goes, as feet do. */
function wound(steps: readonly Step[]): Step[] {
  return steps.map((step, i) => {
    const [before, after] = [steps[i - 1] ?? step, steps[i + 1] ?? step];
    // Stryker disable next-line LogicalOperator,ConditionalExpression: two steps of a curve are never in one place
    const along = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    const aside = 3 * Math.sin(i * 0.15) + 1.1 * Math.sin(i * 0.33 + 1);
    return {
      x: step.x - ((after.z - before.z) / along) * aside,
      z: step.z + ((after.x - before.x) / along) * aside,
    };
  });
}

/** Over how many steps to each side a path bends to go round a trunk. */
const BEND = 6;

/**
 * Bends a path round each trunk in its way, all of the bend to one side so that it is not torn apart. Trees stand
 * well apart, so there is always room between.
 */
function round(steps: Step[], trees: readonly Plant[]): Step[] {
  for (const tree of trees) {
    const clear = tree.radius + PAST;
    let nearest = 0;
    let best = Number.POSITIVE_INFINITY;
    steps.forEach(({ x, z }, i) => {
      // Not `Math.hypot`, which takes many times as long, and this is asked of every step for every tree.
      const away = Math.sqrt((x - tree.x) ** 2 + (z - tree.z) ** 2);
      // Stryker disable next-line EqualityOperator: which of two equally near steps makes no difference
      if (away < best) [best, nearest] = [away, i];
    });
    // Stryker disable next-line EqualityOperator: a path exactly as far off as it may be is not moved either way
    if (best >= clear) continue;
    const [at, before, after] = [
      steps[nearest] as Step,
      steps[nearest - 1] ?? (steps[nearest] as Step),
      steps[nearest + 1] ?? (steps[nearest] as Step),
    ];
    const along = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    const normal = { x: -(after.z - before.z) / along, z: (after.x - before.x) / along };
    const off = (at.x - tree.x) * normal.x + (at.z - tree.z) * normal.z;
    // Stryker disable next-line EqualityOperator: a trunk dead on the path may be passed on either side
    const side = off < 0 ? -1 : 1;
    const needed = clear - side * off;
    for (let n = -BEND; n <= BEND; n++) {
      // Stryker disable next-line ArithmeticOperator: the bend is the same to both sides, so counting it backwards is too
      const step = steps[nearest + n];
      if (!step) continue;
      const share = Math.cos((n / (BEND + 1)) * (Math.PI / 2)) ** 2;
      // Stryker disable next-line ArithmeticOperator: to divide by a side, which is 1 or -1, is to multiply by it
      step.x += normal.x * side * needed * share;
      // Stryker disable next-line ArithmeticOperator: to divide by a side, which is 1 or -1, is to multiply by it
      step.z += normal.z * side * needed * share;
    }
  }
  return steps;
}

export function pathsOf(_valley: Valley, trees: readonly Plant[]): Step[][] {
  // Twice, since bending round one trunk can bring a path up to the next.
  return WAYS.map((way) => round(round(wound(curve(way)), trees), trees));
}
