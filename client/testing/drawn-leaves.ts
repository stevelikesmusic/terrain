import type { Leafy } from '@terrain/shared/world/leaf-places.ts';
import { models, type Point } from './models.ts';

/** The model that draws each kind of leaves up close, on each setting. */
const DRAWN: Record<Leafy, { high: string; low: string }> = {
  tree0: { high: 'canopy0', low: 'canopyFar0' },
  tree1: { high: 'canopy1', low: 'canopyFar1' },
  tree2: { high: 'canopy2', low: 'canopyFar0' },
  tree3: { high: 'canopy3', low: 'canopyFar1' },
  sapling0: { high: 'canopyFar0', low: 'canopyFar0' },
  sapling1: { high: 'canopyFar1', low: 'canopyFar1' },
  shrub: { high: 'shrub', low: 'shrubFar' },
  fern: { high: 'fern', low: 'fern' },
  bough: { high: 'boughLeaves', low: 'boughLeaves' },
};
const FILES = { high: 'plants.glb', low: 'plants_low.glb' };
/** Each triangle is looked at in this many steps along its sides. */
const STEPS = 6;

const read = new Map<string, ReturnType<typeof models>>();

/** Places all over the drawn leaves of a plant of size 1, close together. */
export function drawnLeaves(leafy: Leafy, quality: 'high' | 'low'): Point[] {
  const file = FILES[quality];
  let all = read.get(file);
  if (!all) {
    all = models(file);
    read.set(file, all);
  }
  return (all.get(DRAWN[leafy][quality]) ?? []).flatMap(([a, b, c]) => {
    const places: Point[] = [];
    for (let i = 0; i <= STEPS; i++)
      for (let j = 0; i + j <= STEPS; j++) {
        const [u, v] = [i / STEPS, j / STEPS];
        const mix = (k: 0 | 1 | 2) =>
          (a as Point)[k] * u + (b as Point)[k] * v + (c as Point)[k] * (1 - u - v);
        places.push([mix(0), mix(1), mix(2)]);
      }
    return places;
  });
}
