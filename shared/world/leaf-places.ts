/*
 * Where a mouth finds leaves on each kind of leafy plant: spots that are drawn on every setting. They are read from the
 * models by `scripts/leaves/leaf-places.ts`, which is to be run again when a model changes.
 */
import kept from './leaf-places.json' with { type: 'json' };

export const LEAFY = [
  'tree0',
  'tree1',
  'tree2',
  'tree3',
  'sapling0',
  'sapling1',
  'shrub',
  'fern',
  'bough',
] as const;
export type Leafy = (typeof LEAFY)[number];

/** `x`, `y` and `z` on the model of a plant of size 1, in metres. */
export type LeafPlace = readonly [number, number, number];

const spreads = new Map<Leafy, number>();

/** How far from the plant's own spot the furthest of them is, over the ground. */
export function leafSpread(leafy: Leafy): number {
  let spread = spreads.get(leafy);
  // Stryker disable next-line ConditionalExpression: working it out again gives the same
  if (spread === undefined) {
    spread = Math.max(0, ...leafPlaces(leafy).map(([x, , z]) => Math.hypot(x, z)));
    // Stryker disable next-line CallExpression: working it out again gives the same
    spreads.set(leafy, spread);
  }
  return spread;
}

const places = new Map<Leafy, readonly LeafPlace[]>();

export function leafPlaces(leafy: Leafy): readonly LeafPlace[] {
  let known = places.get(leafy);
  // Stryker disable next-line ConditionalExpression: working it out again gives the same
  if (!known) {
    const hundredths = (kept as Record<Leafy, number[]>)[leafy];
    known = Array.from({ length: hundredths.length / 3 }, (_, i) => {
      const [x, y, z] = hundredths.slice(i * 3, i * 3 + 3) as [number, number, number];
      return [x / 100, y / 100, z / 100] as const;
    });
    // Stryker disable next-line CallExpression: working it out again gives the same
    places.set(leafy, known);
  }
  return known;
}
