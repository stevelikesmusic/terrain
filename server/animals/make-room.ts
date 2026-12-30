import { type Body, between, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import type { BodySize } from '@terrain/shared/movement/body-size.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';

/** Out of one, it can get into the next, so it looks this often. */
const LOOKS = 4;
/** Metres. No computer adds up places more exactly than this needs. */
const HARDLY = 1e-6;

/**
 * Where an animal ends up that wants to go from one place to another, or turn there, among these bodies. It steps aside,
 * at most so many metres, to stay out of them. Undefined when that isn't enough, and it would get deeper into one.
 */
export function besideAll(
  from: Place,
  to: Place,
  size: BodySize,
  others: readonly Body[],
  most: number,
): Place | undefined {
  let aside = { x: 0, z: 0 };
  const at = () => ({ ...to, x: to.x + aside.x, z: to.z + aside.z, ...size });
  for (let look = 0; look < LOOKS; look++)
    for (const other of others) {
      const { gap, x, z } = between(at(), other);
      if (gap >= 0) continue;
      aside = { x: aside.x - x * gap, z: aside.z - z * gap };
      const far = Math.hypot(aside.x, aside.z);
      if (far > most) aside = { x: (aside.x / far) * most, z: (aside.z / far) * most };
    }
  const there = at();
  const isDeeper = others.some((other) => {
    const gap = gapBetween(there, other);
    return gap < -HARDLY && gap < gapBetween({ ...from, ...size }, other) - HARDLY;
  });
  if (isDeeper) return undefined;
  return aside.x === 0 && aside.z === 0 ? to : { x: there.x, z: there.z, heading: to.heading };
}

/** How near the nearest is that this animal comes nearer to by going so many metres on ahead. */
export function gapAhead(from: Place, size: BodySize, others: readonly Body[], metres: number) {
  const { x, z, heading } = from;
  const on = { ...size, heading };
  const ahead = { x: x + Math.sin(heading) * metres, z: z + Math.cos(heading) * metres, ...on };
  const gaps = others
    .map((other) => [gapBetween({ ...from, ...on }, other), gapBetween(ahead, other)] as const)
    .filter(([now, then]) => then < now && then < 0)
    .map(([now]) => now);
  return Math.max(0, Math.min(...gaps));
}
