import { between } from './stroke.ts';
import { tread } from './tread.ts';
import type { Limb, Swimmer } from './way.ts';

/** How long a leg is that lies along the body, and how far it is away from straight back, as shares of its length. */
const LONG = 0.87;
const ASIDE = 0.24;

/**
 * A leg that lies back along the body, `down` as far as it is out to the side. Where legs are close together, they
 * lie less flat, and beside each other.
 */
export function folded({ free, beside }: Swimmer, down: number): Limb {
  const out = Math.max(ASIDE / Math.hypot(1, down), beside);
  const deep = (ASIDE * down) / Math.hypot(1, down);
  const back = Math.sqrt(Math.max(0.05, LONG ** 2 - out ** 2 - deep ** 2));
  const flat = {
    foot: { x: out, y: -deep, z: -back },
    knee: { x: 2, y: 0.3, z: 0 },
    toes: 2.5,
  };
  return between(tread(0), flat, free);
}
