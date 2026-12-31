import type { LeafyPlant } from '../world/browse.ts';
import { leafPlaces, leafSpread } from '../world/leaf-places.ts';
import type { Place } from './walk.ts';

/** How much nearer and further than the mouth usually is a leaf may be, in metres. Further, it would be in the air. */
const NEARER = 0.5;
const FURTHER = 0;
/** A neck that bends down or up brings the mouth this much back, so a leaf so much nearer is best. */
const SHORTER = 0.1;
/** How far to the side the neck and the head turn to a leaf, in radians. */
const TURNS = 0.35;
/** A mouth is still in a leaf that is this far above the highest that it gets, in metres. */
const ABOVE = 0.2;
/** Every mouth gets this high, however low it is carried, in metres. */
const ANY = 0.45;
/** How much a turn of one radian counts against a leaf, beside one metre. */
const TURNING = 0.3;

export interface Leaf {
  x: number;
  z: number;
  /** How high it is, in metres. */
  up: number;
  /** How far it is from where the mouth usually is, in metres, with the turn to it. Less is better. */
  off: number;
  /** Whether the mouth gets to it from here. */
  inReach: boolean;
}

export interface Gets {
  ahead: number;
  top: number;
}

/**
 * The leaf of this plant that a mouth here does best to go to: one that it gets to, if there is one, and else the
 * nearest to that. None of a plant that is too far off to matter.
 */
export function leafFor(
  { kind, x, z, size, turn, lift }: LeafyPlant,
  { x: fromX, z: fromZ, heading }: Place,
  { ahead, top }: Gets,
): Leaf | undefined {
  if (Math.hypot(x - fromX, z - fromZ) > leafSpread(kind) * size + ahead + FURTHER)
    return undefined;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const [faceX, faceZ] = [Math.sin(heading), Math.cos(heading)];
  let best: Leaf | undefined;
  for (const [u, v, w] of leafPlaces(kind)) {
    const up = lift + v * size;
    if (up > Math.max(top, ANY) + ABOVE) continue;
    const leafX = x + (u * cos + w * sin) * size;
    const leafZ = z + (w * cos - u * sin) * size;
    const [dx, dz] = [leafX - fromX, leafZ - fromZ];
    const forward = dx * faceX + dz * faceZ;
    const aside = dx * faceZ - dz * faceX;
    const more = Math.hypot(forward, aside) - ahead;
    const turns = Math.abs(Math.atan2(aside, forward));
    // A leaf near the highest that the mouth gets is harder to get to.
    const off = Math.abs(more + SHORTER) + TURNING * turns + Math.max(0, up - top + SHORTER);
    const inReach = more >= -NEARER && more <= FURTHER && turns <= TURNS;
    if (best && (best.inReach !== inReach ? best.inReach : best.off <= off)) continue;
    best = { x: leafX, z: leafZ, up, off, inReach };
  }
  return best;
}
