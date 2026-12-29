import type { Quality } from '../view/settings.ts';
import fourLegs from './files/four-legs.json' with { type: 'json' };
import noLegs from './files/no-legs.json' with { type: 'json' };

// What the look-test creature is made of. Each body has the same first 14 bones. Legs, or more of the tail, follow.
// It looks along +z in its own space, its left is +x, and it stands on y = 0.

export const BONE = {
  hips: 0,
  loins: 1,
  back: 2,
  chest: 3,
  neck: 4,
  throat: 5,
  head: 6,
  jaw: 7,
  tail: 8,
} as const;
/** The skin was made with the mouth open this far, in radians. */
export const JAW_OPEN = 0.34;
/** The last joint of a leg is this high above the sole. */
export const PAW_HEIGHT = 0.05;

export interface Leg {
  /** The bone of the trunk that it hangs from, and the first of its own eight. */
  root: number;
  bone: number;
  /** 1 on the creature's left and -1 on its right. */
  side: number;
  /** Where the paw stands, and the way from the paw up to the heel. */
  foot: number[];
  shin: number[];
  /** Its joints bend around this, standing. In the skin as it was made, the knee points along `bindPole`. */
  hinge: number[];
  bindPole: number[];
  hock: number;
  lean: number;
  fold: number;
  /** How far it swings out on its way forward. */
  wide: number;
  /** How far in front of the middle it hangs. */
  hipZ: number;
  /** How thick it is at the hip, knee and heel. */
  radii: number[];
}

/** A piece of the trunk, for keeping knees out of it. */
export interface TrunkPiece {
  bone: number;
  lump?: { at: number[]; radii: number[] };
  cone?: { from: number[]; to: number[]; fromRadius: number; toRadius: number; wide: number };
}

/** One mesh in the file of a skin, and the box that its points are in. */
export interface Piece {
  vertices: number;
  corners: number;
  smallest: number[];
  largest: number[];
}

/** What is drawn of a creature: skin with eyelids, everything hard with the tongue, ears with the tail's fan, an eye. */
export type Pieces = Record<'skin' | 'hard' | 'ears' | 'eye', Piece>;

/** Something on the head that turns by itself. */
export interface Turning {
  at: number[];
  turn: number[];
}

export interface Body {
  joints: number[][];
  parents: number[];
  tailBones: number;
  /** From a point on the body to the same point in the space where the skin's pattern is painted. */
  pattern: number[];
  legs: Leg[];
  trunk: TrunkPiece[];
  eyes: (Turning & { radius: number })[];
  ears: Turning[];
  heart: { at: number[]; radius: number };
  heartInPattern: number[];
  legLength: number;
  length: number;
  chestRadius: number;
  bellyRadius: number;
  versions: Record<Quality, Pieces>;
}

export const BODIES: { four: Body; none: Body } = { four: fourLegs, none: noLegs };
export type BodyName = keyof typeof BODIES;
