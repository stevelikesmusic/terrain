import type { Point } from '@terrain/shared/movement/point.ts';

/** What decides how a body swims. */
export interface Build {
  /** How many pairs of legs it has. */
  pairs: number;
  /** The length of its shortest legs, and of its tail, as shares of how wide its back is. */
  high: number;
  tail: number;
  /** How long its rear legs are, as a share of its front ones. */
  rear: number;
}

/** A leg that a body swims with. */
export interface Swimmer {
  /** Which pair it belongs to, counted from the rear, and how many there are. */
  pair: number;
  pairs: number;
  side: 'left' | 'right';
  /**
   * How freely the legs of its body can stroke, from 1 to 0 for legs so close together that they have to move as one. A
   * way to swim has to keep them clear of each other at 0.
   */
  free: number;
  /** How far the body bulges out beside this leg, further than its hip, in leg lengths. */
  beside: number;
}

/** How a leg is held in the water. */
export interface Limb {
  /** From its hip, in leg lengths: out to its own side, up, and ahead. */
  foot: Point;
  /** Where its knee points besides the way it bends on land, in the same directions. */
  knee: Point;
  /** How far its toes point down, in radians. At a quarter turn, the sole pushes straight back. */
  toes: number;
}

/** What the body does with each stroke. */
export interface BodyMoves {
  /** How far its nose is up when it swims with all it has, in radians. */
  nose: number;
  /** How much of the wave of a long body goes through this one, from 0 to 1. */
  waves: number;
  /** Pushes in every stroke that carry it ahead, how long each takes, and how far they do, as shares of a stroke. */
  surges: { times: number; takes: number; far: number };
  /** How far each push lifts it, in lengths of its legs. */
  rises: number;
  /** How far it turns and rolls toward the side that does not push, in radians. */
  turns: number;
  rolls: number;
}

/** A way to swim with legs. To add one, write a file like the others here, and put it in the list in `ways.ts`. */
export interface Way {
  /** Whether a body is built to swim like this. */
  suits(build: Build): boolean;
  /** Strokes in a second for a leg of 42 centimetres. Longer ones take their time. */
  often: number;
  /** How much of its stroke is over for this leg, from 0 to 1, after so many strokes of the body. */
  clock(leg: Swimmer, strokes: number): number;
  /** Share of a stroke in which a foot pushes. */
  pushes: number;
  /** `steers` is how sharply the body turns toward the side of this leg, from 1 to -1 for away from it. */
  limb(leg: Swimmer, now: number, steers: number): Limb;
  body: BodyMoves;
}
