import type { Tuning } from '../tuning/tuning.ts';
import type { Sky } from './sky.ts';

/** Degrees Celsius in the shade. `altitude` is 0 at the river and 1 on top of the ridge. */
export function airTemperature(_sky: Sky, _altitude: number, _climate: Tuning['climate']): number {
  return 0;
}
