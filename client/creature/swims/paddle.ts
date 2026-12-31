import type { Point } from '@terrain/shared/movement/point.ts';
import { mix } from '../numbers.ts';

/** Share of a stroke in which the foot pushes back. The way forward again takes longer. */
const PUSHES = 0.42;
/** How far below its hip a foot goes round, how far ahead and behind, and how far up on its way forward, in leg lengths. */
const BELOW = 0.72;
const SWEEPS = 0.3;
const LIFTS = 0.18;
/** The strokes of a body that stays in one place are this much smaller. */
const SMALL = 0.3;
/** Strokes in a second for a leg of this length. As in walking, longer legs take their time. */
const OFTEN = { still: 0.45, fast: 1.5, atMetres: 0.42 };

export const strokesPerSecond = (long: number, effort: number) =>
  mix(OFTEN.still, OFTEN.fast, effort) * Math.sqrt(OFTEN.atMetres / long);

/** Where a paddling foot is from its hip, when this share of its stroke is over: quickly back, then up and slowly forward. */
export function paddled(done: number, long: number, effort: number): Pick<Point, 'y' | 'z'> {
  const isPushing = done < PUSHES;
  const part = isPushing ? done / PUSHES : (done - PUSHES) / (1 - PUSHES);
  const size = mix(SMALL, 1, effort) * long;
  const ahead = Math.cos(Math.PI * part) * (isPushing ? 1 : -1);
  const up = isPushing ? 0 : Math.sin(Math.PI * part) ** 2;
  return { y: LIFTS * size * up - BELOW * long, z: SWEEPS * size * ahead };
}
