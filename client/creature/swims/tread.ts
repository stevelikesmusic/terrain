import type { Limb } from './way.ts';

/** Strokes in a second of a body that stays in one place, for a leg of 42 centimetres. */
export const TREADS_OFTEN = 0.45;

/** Every body that stays in one place treads the water like this: slow, small circles with the feet out to the sides. */
export function tread(now: number): Limb {
  const round = 2 * Math.PI * now;
  return {
    foot: { x: 0.42 + 0.1 * Math.sin(round), y: -0.68, z: 0.13 * Math.cos(round) },
    knee: { x: 0.8, y: 0.2, z: 0 },
    toes: 0.35 + 0.3 * Math.sin(round),
  };
}
