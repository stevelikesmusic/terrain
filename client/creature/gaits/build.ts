import type { Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Build, Stepping } from './gait.ts';

/** How a body on these legs is built, with these pieces of its back. */
export function buildOf(
  back: Volume[],
  legs: readonly (Stepping & { hip: Point; long: number })[],
  stiff: number,
): Build {
  const widths = back.map(({ fromRadius, toRadius }) => fromRadius + toRadius);
  const wide = widths.reduce((sum, width) => sum + width, 0) / widths.length;
  const hips = legs.map(({ hip }) => hip.z);
  return {
    pairs: new Set(legs.map(({ pair }) => pair)).size,
    long: (Math.max(...hips) - Math.min(...hips)) / wide,
    high: Math.min(...legs.map(({ long }) => long)) / wide,
    stiff,
  };
}
