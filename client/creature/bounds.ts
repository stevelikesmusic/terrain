import { add } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { minus, unit } from './point.ts';

/** How far a body reaches back, ahead, to each side and up, in metres. */
export function boundsOf(volumes: readonly Volume[]) {
  const ends = volumes.flatMap(({ from, to, fromRadius, toRadius, tall, snout = 0 }) => [
    { ...from, radius: fromRadius, tall },
    { ...to, radius: toRadius, tall },
    { ...add(to, unit(minus(to, from)), Math.max(0, snout - toRadius)), radius: toRadius, tall },
  ]);
  const back = Math.min(...ends.map(({ z, radius }) => z - radius));
  const front = Math.max(...ends.map(({ z, radius }) => z + radius));
  const top = Math.max(...ends.map(({ y, radius, tall }) => y + radius * tall));
  const side = Math.max(...ends.map(({ x, radius }) => Math.abs(x) + radius));
  return { back, front, side, top };
}
