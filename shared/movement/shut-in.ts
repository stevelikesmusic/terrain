import type { Others } from './among-players.ts';
import type { Body } from './bodies-apart.ts';
import { type Pace, type Place, walk } from './walk.ts';

/** Someone is shut in when other players shut at least so many of these ways, evenly all round. */
const SHUT = 3;
const WAYS_AWAY = 8;
/** Looking ahead, this much is walked at a time, in seconds, and so often at most. */
const STRIDE = 0.1;
const LOOKS_AHEAD = 40;
/** To go round others takes at most so many times longer than the same way without them. */
const ROUND_OTHERS = 3;

export interface Way {
  x: number;
  z: number;
}

export const far = (a: Way, b: Way) => Math.hypot(a.x - b.x, a.z - b.z);

/** Whether two others are so near on opposite sides. */
export function isBetween(place: Way, players: readonly Body[], metres: number): boolean {
  const ways = players.map(({ x, z }) => ({ x: x - place.x, z: z - place.z }));
  // Stryker disable next-line EqualityOperator: nobody is exactly so far away
  const near = ways.filter(({ x, z }) => Math.hypot(x, z) < metres);
  return near.some((a) => near.some((b) => a.x * b.x + a.z * b.z < 0));
}

/** Whether other players keep someone from getting so far away, on the way they want or on many ways at all. */
export function isShutIn(
  from: Place,
  wanted: Way,
  pace: Pace,
  away: number,
  others: Others,
): boolean {
  const isShut = (way: Way) => isShutThere(from, way, pace, away, others);
  const ways = Array.from({ length: WAYS_AWAY }, (_, i) => {
    const turn = (2 * Math.PI * i) / WAYS_AWAY;
    return { x: Math.sin(turn), z: Math.cos(turn) };
  });
  return isShut(wanted) || ways.filter(isShut).length >= SHUT;
}

/** Without other players, that way has to lead away, or it isn't they who shut it. */
function isShutThere(
  from: Place,
  { x, z }: Way,
  pace: Pace,
  away: number,
  { bodies, players }: Others,
): boolean {
  const push = { x, z, run: false };
  const strides = (solid: readonly Body[], most: number) => {
    let place = from;
    let count = 0;
    // Stryker disable next-line EqualityOperator: nobody is exactly so far away
    for (; count < most && far(place, from) < away; count++)
      place = walk(place, push, pace, STRIDE, solid);
    return count;
  };
  const alone = strides(bodies, LOOKS_AHEAD);
  const most = alone * ROUND_OTHERS;
  return alone < LOOKS_AHEAD && strides([...bodies, ...players], most) === most;
}
