import type { Volume } from '@terrain/shared/movement/trunk.ts';

/** How far a body reaches back, ahead and up, in metres. */
export function boundsOf(volumes: readonly Volume[]) {
  const ends = volumes.flatMap(({ from, to, fromRadius, toRadius, tall }) => [
    { ...from, radius: fromRadius, tall },
    { ...to, radius: toRadius, tall },
  ]);
  const back = Math.min(...ends.map(({ z, radius }) => z - radius));
  const front = Math.max(...ends.map(({ z, radius }) => z + radius));
  const top = Math.max(...ends.map(({ y, radius, tall }) => y + radius * tall));
  return { back, front, top };
}
