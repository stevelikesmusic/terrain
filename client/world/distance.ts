import type { Plant } from '@terrain/shared/world/plants.ts';
import map from '@terrain/shared/world/valley.json' with { type: 'json' };
import { chance, type theValley } from '@terrain/shared/world/valley.ts';
import type { Mesh } from './meshes.ts';

/*
 * What is seen beyond the valley and far across it: land that goes on past the edge, and the woods on it. Nobody can
 * walk there, so only High draws it and nothing in the rules knows of it.
 */

type Valley = ReturnType<typeof theValley>;

export interface Distance {
  /** How many metres the land goes on past the edge. */
  reach: number;
  /** The side, in metres, of each square of that land that may hold a tree. */
  cell: number;
  /** How high its hills rise above the edge, and how much they differ. */
  hills: number[];
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => clamp(x) * clamp(x) * (3 - 2 * clamp(x));

/** Metres past the edge by which the hills have risen in full. */
const RISEN_BY = 130;
/** Metres beside the river's bed over which the hills come down to it. */
const RIVER_SIDES = 70;

/** Gentle lumps about `size` metres across, from 0 to 1. */
function lumps(x: number, z: number, size: number): number {
  const [u, w] = [x / size, z / size];
  const [i, k] = [Math.floor(u), Math.floor(w)];
  const [s, t] = [ease(u - i), ease(w - k)];
  const north = chance(i, k) * (1 - s) + chance(i + 1, k) * s;
  const south = chance(i, k + 1) * (1 - s) + chance(i + 1, k + 1) * s;
  return north * (1 - t) + south * t;
}

export function beyondOf({ half, groundAt }: Valley, { hills }: Distance) {
  const [rise = 0, differ = 0] = hills;
  const { course, halfWidth } = map.river;
  const ends = [course[0], course.at(-1)] as { x: number }[];
  return {
    /** The height of the ground at and past the edge. At the edge it is the valley's own. */
    heightAt(x: number, z: number): number {
      const within = (p: number) => Math.min(half, Math.max(-half, p));
      const [edgeX, edgeZ] = [within(x), within(z)];
      const edge = groundAt(edgeX, edgeZ).height;
      const past = Math.hypot(x - edgeX, z - edgeZ);
      // The river runs on to the north and the south.
      const river = (z < 0 ? ends[0] : ends[1]) as { x: number };
      const open = Math.abs(z) > half ? ease((Math.abs(x - river.x) - halfWidth) / RIVER_SIDES) : 1;
      return edge + ease(past / RISEN_BY) * open * (rise + differ * (2 * lumps(x, z, 110) - 1));
    },
  };
}

type Beyond = ReturnType<typeof beyondOf>;

/** How far past the edge each ring of the land lies: close together where they are seen best. */
const RINGS = [0, 0.02, 0.06, 0.12, 0.2, 0.33, 0.54, 0.77, 1];

/**
 * The land past the edge as rings of squares round the valley, one side after another. Along the edge its points are
 * the valley's own, so that no gap shows between the two.
 */
export function beyondMesh(
  { half, spacing }: Valley,
  { heightAt }: Beyond,
  { reach }: Distance,
): Mesh {
  const steps = (2 * half) / spacing;
  /** Each side from one corner to the next, going round. */
  const sides: ((p: number, out: number) => [number, number])[] = [
    (p, out) => [p * out, -half * out],
    (p, out) => [half * out, p * out],
    (p, out) => [-p * out, half * out],
    (p, out) => [-half * out, -p * out],
  ];
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (const side of sides) {
    const first = positions.length / 3;
    for (const ring of RINGS)
      for (let step = 0; step <= steps; step++) {
        const [x, z] = side(step * spacing - half, (half + ring * reach) / half);
        const y = heightAt(x, z);
        positions.push(x, y, z);
        const east = (heightAt(x + 4, z) - heightAt(x - 4, z)) / 8;
        const south = (heightAt(x, z + 4) - heightAt(x, z - 4)) / 8;
        const length = Math.hypot(east, 1, south);
        normals.push(-east / length, 1 / length, -south / length);
        // Darker and lighter patches, as the woods' floor has.
        const shade = 0.75 + 0.5 * lumps(x, z, 23);
        colors.push(0.09 * shade, 0.17 * shade, 0.045 * shade);
      }
    for (let ring = 0; ring < RINGS.length - 1; ring++)
      for (let step = 0; step < steps; step++) {
        const inner = first + ring * (steps + 1) + step;
        const outer = inner + steps + 1;
        index.push(inner, inner + 1, outer, inner + 1, outer + 1, outer);
      }
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    colors: Float32Array.from(colors),
    index,
  };
}

export interface FarTree {
  x: number;
  y: number;
  z: number;
  size: number;
  shape: number;
  /** Whether it is past the edge, where no nearer model stands for it. */
  past: boolean;
}

/** Every tree of the valley where it stands, and the woods past the edge. */
export function distantWoods(valley: Valley, trees: readonly Plant[], distance: Distance) {
  const { half, groundAt } = valley;
  const { reach, cell } = distance;
  const { heightAt } = beyondOf(valley, distance);
  const woods: FarTree[] = trees.map(({ x, z, size, shape }) => ({
    x,
    y: groundAt(x, z).height,
    z,
    size,
    shape,
    past: false,
  }));
  const from = -half - reach;
  const across = Math.floor((2 * (half + reach)) / cell);
  for (let row = 0; row < across; row++)
    for (let column = 0; column < across; column++) {
      const roll = (n: number) => chance(column * 8 + n, row + 40_000);
      const x = from + (column + roll(0)) * cell;
      const z = from + (row + roll(1)) * cell;
      if (Math.max(Math.abs(x), Math.abs(z)) <= half) continue;
      const y = heightAt(x, z);
      // Some gaps, so that it is not a carpet, and none in the river.
      if (roll(2) < 0.15 || y < 0.6) continue;
      const shape = roll(3) < 0.5 ? 0 : 1;
      woods.push({ x, y, z, size: 0.9 + 0.7 * roll(4), shape, past: true });
    }
  return woods;
}
