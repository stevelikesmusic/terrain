import type { LeafyPlant } from '../world/browse.ts';
import { theValley } from '../world/valley.ts';
import { leafPlaces, leafSpread } from '../world/leaf-places.ts';
import type { Place } from './walk.ts';

/** How much nearer and further than the mouth usually is a leaf may be, in metres. Further, it would be in the air. */
const NEARER = 0.5;
const FURTHER = 0.15;
/** A branch hangs free, so the head is in view there without the neck stretching as far. */
const FURTHER_AT_BRANCH = 0.05;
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
  { x: fromX, z: fromZ, heading }: Place,
  { ahead, top }: Gets,
): Leaf | undefined {
  if (Math.hypot(x - fromX, z - fromZ) > leafSpread(kind) * size + ahead + FURTHER)
    return undefined;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const [faceX, faceZ] = [Math.sin(heading), Math.cos(heading)];
  const { groundAt } = theValley();
  const root = groundAt(x, z).height;
  // How much higher the plant stands than the creature does.
  const uphill = root - groundAt(fromX, fromZ).height;
  // A creature leans with the ground, which takes a raised mouth back down the slope.
  const rise = (east: number, south: number) =>
    groundAt(fromX + east * ahead, fromZ + south * ahead).height -
    groundAt(fromX - east * ahead, fromZ - south * ahead).height;
  const onward = Math.atan(rise(faceX, faceZ) / (2 * ahead));
  const sideways = Math.atan(rise(faceZ, -faceX) / (2 * ahead));
  let best: Leaf | undefined;
  for (const [u, v, w] of leafPlaces(kind)) {
    const high = lift + v * size + uphill;
    const leafX = x + (u * cos + w * sin) * size;
    const leafZ = z + (w * cos - u * sin) * size;
    const [dx, dz] = [leafX - fromX, leafZ - fromZ];
    const east = dx * faceX + dz * faceZ;
    const south = dx * faceZ - dz * faceX;
    // Where the leaf is for the creature, which is tipped.
    const forward = east * Math.cos(onward) + high * Math.sin(onward);
    const aside = south * Math.cos(sideways) + high * Math.sin(sideways);
    const up =
      high * Math.cos(onward) * Math.cos(sideways) -
      east * Math.sin(onward) -
      south * Math.sin(sideways);
    if (up > Math.max(top, ANY) + ABOVE) continue;
    const more = Math.hypot(forward, aside) - ahead;
    const turns = Math.abs(Math.atan2(aside, forward));
    // A leaf near the highest that the mouth gets is harder to get to.
    const off = Math.abs(more + SHORTER) + TURNING * turns + Math.max(0, up - top + SHORTER);
    const inReach =
      more >= -NEARER && more <= (kind === 'bough' ? FURTHER_AT_BRANCH : FURTHER) && turns <= TURNS;
    if (best && (best.inReach !== inReach ? best.inReach : best.off <= off)) continue;
    best = { x: leafX, z: leafZ, up: high, off, inReach };
  }
  if (!best) return undefined;
  // Counted so far from the creature's ground.
  return { ...best, up: best.up - uphill + root - groundAt(best.x, best.z).height };
}
