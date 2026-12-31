import { theValley } from '../world/valley.ts';
import type { Place } from './walk.ts';

/** Water counts this far round the way a creature faces, in radians: a third of a turn, half to each side. */
const AHEAD = (2 * Math.PI) / 3;
/** That is looked through in so many even steps. Sines are fine here: the server's answer is the one that counts. */
const STEPS = 4;

/**
 * Whether a creature here can drink: it stands or swims in water, or there is some in front of it, this near. The server
 * asks before it drinks, and the device to say that it can.
 */
export function waterInReach({ x, z, heading }: Place, metres: number): boolean {
  const { waterAt } = theValley();
  if (waterAt(x, z)) return true;
  const from = heading - AHEAD / 2;
  const ways = Array.from({ length: STEPS + 1 }, (_, step) => from + (step / STEPS) * AHEAD);
  return [metres / 2, metres].some((out) =>
    ways.some((way) => waterAt(x + Math.sin(way) * out, z + Math.cos(way) * out)),
  );
}
