import type { Push } from '@terrain/shared/movement/walk.ts';
import type { Move } from './controls.ts';

export function pushFrom(_move: Move, _looking: number): Push {
  return { x: 0, z: 0, run: false };
}
