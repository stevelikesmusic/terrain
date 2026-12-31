/*
 * Writes `shared/world/leaf-places.json` from the plant models: for each kind of leafy plant, spots spread over its
 * leaves that are drawn both on High and on Low. Run it again when a model changes: `node scripts/leaves/leaf-places.ts`.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drawnLeaves } from './drawn-leaves.ts';
import type { Point } from './models.ts';
import { LEAFY, type Leafy } from '../../shared/world/leaf-places.ts';

/** A spot for each cube of this side that has leaves, for a plant of size 1. */
const SPACING: Partial<Record<Leafy, number>> = { shrub: 0.45, fern: 0.2, bough: 0.25 };
const TREE_SPACING = 0.6;
/** Leaves on the other setting are this close, or a mouth would hang in the air there. */
const SAME = 0.12;
/** What lies on the ground is no leaf to aim at. */
const LOWEST = 0.15;
/** No mouth gets higher than this on a tree of size 1. */
const HIGHEST = 5;

const distance = ([x, y, z]: Point, [u, v, w]: Point) => Math.hypot(x - u, y - v, z - w);

/** Points by the cube of this side that they are in. */
function cubes(points: readonly Point[], side: number) {
  const all = new Map<string, Point[]>();
  for (const point of points) {
    const key = point.map((v) => Math.floor(v / side)).join();
    const there = all.get(key);
    if (there) there.push(point);
    else all.set(key, [point]);
  }
  return all;
}

function near(point: Point, others: Map<string, Point[]>) {
  const [a, b, c] = point.map((v) => Math.floor(v / SAME)) as Point;
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1])
        if (
          others.get(`${a + x},${b + y},${c + z}`)?.some((other) => distance(point, other) < SAME)
        )
          return true;
  return false;
}

/** How far a spot is from the middle of its plant, or of its bunch at a branch. */
const out = ([x, y, z]: Point, leafy: Leafy) =>
  leafy === 'bough' ? Math.hypot(x, y - 0.4, z) : Math.hypot(x, z);

function spots(leafy: Leafy): number[] {
  const low = cubes(drawnLeaves(leafy, 'low'), SAME);
  const both = drawnLeaves(leafy, 'high').filter(
    (point) =>
      point[1] > (leafy === 'bough' ? -0.2 : LOWEST) && point[1] < HIGHEST && near(point, low),
  );
  // The lowest in each cube, since a mouth that reaches up gets to those first, and the one furthest out, so that a
  // mouth stops at the edge of the plant and the head behind it stays in view.
  return [...cubes(both, SPACING[leafy] ?? TREE_SPACING).values()].flatMap((there) => {
    const lowest = there.reduce((a, b) => (a[1] <= b[1] ? a : b));
    const outer = there.reduce((a, b) => (out(a, leafy) >= out(b, leafy) ? a : b));
    return [...new Set([lowest, outer])].flatMap((spot) => spot.map((v) => Math.round(v * 100)));
  });
}

const lines = LEAFY.map((leafy) => `  "${leafy}": ${JSON.stringify(spots(leafy))}`);
const file = fileURLToPath(new URL('../../shared/world/leaf-places.json', import.meta.url));
writeFileSync(file, `{\n${lines.join(',\n')}\n}\n`);
// Laid out as the rest of the code is, so that the check of that passes.
execFileSync('pnpm', ['exec', 'biome', 'format', '--write', file], { stdio: 'inherit' });
