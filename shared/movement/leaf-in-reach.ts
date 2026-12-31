import type { LeafyPlant } from '../world/browse.ts';
import { theValley } from '../world/valley.ts';
import { leaningAt } from './lean.ts';
import { leafPlaces, leafSpread } from '../world/leaf-places.ts';
import type { Place } from './walk.ts';

/** How much nearer and further than the mouth usually is a leaf may be, in metres. Further, it would be in the air. */
const NEARER = 0.8;
const FURTHER = 0.2;
/** A neck that bends down or up brings the mouth this much back, so a leaf so much nearer is best. */
const SHORTER = 0.1;
/** How far to the side the neck and the head turn to a leaf, in radians. */
const TURNS = 0.8;
/** A mouth is still in a leaf that is this far above the highest that it gets, in metres. */
const ABOVE = 0.2;
/** Every mouth gets this high, however low it is carried, in metres. */
const ANY = 0.45;
/** How much a turn of one radian counts against a leaf, beside one metre. */
const TURNING = 0.3;

export interface Leaf {
  x: number;
  z: number;
  /** How high it is above the ground under it, in metres. */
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
  place: Place,
  { ahead, top }: Gets,
): Leaf | undefined {
  // Stryker disable next-line ConditionalExpression,EqualityOperator,ArithmeticOperator: only saves looking
  if (Math.hypot(x - place.x, z - place.z) > leafSpread(kind) * size + ahead + FURTHER)
    return undefined;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const { groundAt } = theValley();
  const root = groundAt(x, z).height;
  // How much higher the plant stands than the creature does.
  const uphill = root - groundAt(place.x, place.z).height;
  const seen = leaningAt(groundAt, place, ahead);
  let best: (Leaf & { above: number }) | undefined;
  for (const [u, v, w] of leafPlaces(kind)) {
    const above = lift + v * size;
    const leafX = x + (u * cos + w * sin) * size;
    const leafZ = z + (w * cos - u * sin) * size;
    // Where the leaf is for the creature, which is tipped.
    const at = seen([leafX - place.x, above + uphill, leafZ - place.z]);
    // Stryker disable next-line EqualityOperator: no leaf is exactly so high
    if (at.up > Math.max(top, ANY) + ABOVE) continue;
    const more = Math.hypot(at.ahead, at.left) - ahead;
    const turns = Math.abs(Math.atan2(at.left, at.ahead));
    // A leaf near the highest that the mouth gets is harder to get to.
    const off = Math.abs(more + SHORTER) + TURNING * turns + Math.max(0, at.up - top + SHORTER);
    // Stryker disable next-line EqualityOperator: no leaf is exactly on an edge of what a mouth gets to
    const inReach = more >= -NEARER && more <= FURTHER && turns <= TURNS;
    // Stryker disable next-line EqualityOperator: which of two equally good is taken makes no difference
    if (best && (best.inReach === inReach ? best.off <= off : best.inReach)) continue;
    best = { x: leafX, z: leafZ, up: 0, above, off, inReach };
  }
  if (!best) return undefined;
  const { above, ...leaf } = best;
  return { ...leaf, up: root + above - groundAt(leaf.x, leaf.z).height };
}
