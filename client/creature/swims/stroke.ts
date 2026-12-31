import { mix } from '../numbers.ts';
import type { Limb } from './way.ts';

/**
 * How far a foot is on its way: from 0 at the start of its push to 1 at the end, and back to 0. It starts and stops
 * softly, and the push takes this share of the stroke.
 */
export function sweep(now: number, pushes: number) {
  const part = now < pushes ? now / pushes : 1 + (now - pushes) / (1 - pushes);
  return (1 - Math.cos(Math.PI * part)) / 2;
}

/** How far a foot is into its way back: 0 at both ends and during the push, and 1 halfway. */
export function returning(now: number, pushes: number) {
  return now < pushes ? 0 : Math.sin((Math.PI * (now - pushes)) / (1 - pushes)) ** 2;
}

/** A leg on its way from one place to another. */
export function between(from: Limb, to: Limb, share: number): Limb {
  const point = (of: 'foot' | 'knee') => ({
    x: mix(from[of].x, to[of].x, share),
    y: mix(from[of].y, to[of].y, share),
    z: mix(from[of].z, to[of].z, share),
  });
  return { foot: point('foot'), knee: point('knee'), toes: mix(from.toes, to.toes, share) };
}
