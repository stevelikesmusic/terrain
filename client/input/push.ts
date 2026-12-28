import type { Push } from '@terrain/shared/movement/walk.ts';
import type { Move } from './controls.ts';

/** Turns what the player sees as right and forward into a direction in the world. `looking` is a heading. */
export function pushFrom({ right, forward, run }: Move, looking: number): Push {
  const [sin, cos] = [Math.sin(looking), Math.cos(looking)];
  return { x: forward * sin - right * cos, z: forward * cos + right * sin, run };
}
