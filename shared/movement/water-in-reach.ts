import { theValley } from '../world/valley.ts';

/** Ways round to look for water. Sines are fine here: the server's answer is the one that counts. */
const WAYS = 16;

/**
 * Whether there is water here, or this near on any side. The server asks before a creature drinks, and the device to
 * say that it can.
 */
export function waterInReach({ x, z }: { x: number; z: number }, metres: number): boolean {
  const { waterAt } = theValley();
  return [metres / 2, metres].some((out) =>
    Array.from({ length: WAYS }, (_, way) => (way / WAYS) * 2 * Math.PI).some((turn) =>
      waterAt(x + Math.sin(turn) * out, z + Math.cos(turn) * out),
    ),
  );
}
