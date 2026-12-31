import type { Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { minus, size } from '../point.ts';
import type { Build, Stepping } from './gait.ts';

/** How a body on these legs is built, with these pieces of its back and a tail this long, in metres. */
export function buildOf(
  back: Volume[],
  legs: readonly (Stepping & { hip: Point; long: number })[],
  { stiff, tail }: { stiff: number; tail: number },
): Build {
  const widths = back.map(({ fromRadius, toRadius }) => fromRadius + toRadius);
  const wide = widths.reduce((sum, width) => sum + width, 0) / widths.length;
  const backLong = back.reduce((sum, { from, to }) => sum + size(minus(to, from)), 0);
  const hips = legs.map(({ hip }) => hip.z);
  const shortest = Math.min(...legs.map(({ long }) => long));
  return {
    pairs: new Set(legs.map(({ pair }) => pair)).size,
    long: (Math.max(...hips) - Math.min(...hips)) / wide,
    high: shortest / wide,
    stiff,
    tail: tail / backLong,
  };
}
