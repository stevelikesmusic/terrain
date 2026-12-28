import type { Tuning } from '../tuning/tuning.ts';
import type { Sky } from './sky.ts';

/** Warmth follows this much of a sine wave each day, so it peaks in the afternoon, not at noon. */
const DAY_TURN = Math.PI * 0.75;

/** Degrees Celsius in the shade. `altitude` is 0 at the river and 1 on top of the ridge. */
export function airTemperature(
  { phase, progress }: Sky,
  altitude: number,
  { warmestDay, coldestNight, ridgeCooler }: Tuning['climate'],
): number {
  const warmth =
    phase === 'day' ? Math.sin(DAY_TURN * progress) : Math.sin(DAY_TURN) * (1 - progress);
  return coldestNight + (warmestDay - coldestNight) * warmth - ridgeCooler * altitude;
}
