import { theValley } from '../world/valley.ts';
import { add, type Point } from './point.ts';

const WAYS = 16;
/** Ways round to look for water. Sines are fine here: the server's answer is the one that counts. */
const ROUND: Point[] = Array.from({ length: WAYS }, (_, way) => {
  const turn = (way / WAYS) * 2 * Math.PI;
  return { x: Math.sin(turn), y: 0, z: Math.cos(turn) };
});

/**
 * Whether there is water this near on any side. The server asks before a creature drinks, and the device to say that
 * it can.
 */
export function waterInReach({ x, z }: { x: number; z: number }, metres: number): boolean {
  const { waterAt } = theValley();
  const here = { x, y: 0, z };
  return [metres / 2, metres].some((out) =>
    ROUND.some((way) => {
      const there = add(here, way, out);
      return waterAt(there.x, there.z);
    }),
  );
}
