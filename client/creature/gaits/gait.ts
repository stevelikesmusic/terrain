/** How far a body moves with its steps, as shares of the length of its legs, or in radians. */
export interface Moves {
  /** How much each pair of legs lifts the back above it as it pushes off. */
  rises: number;
  /** How far the back goes to the side, over the foot that stands. */
  sways: number;
  /** How much a hip is lifted by the weight on the other one. */
  rolls: number;
  /** How much hips and shoulders turn with the legs. */
  twists: number;
  /** How much the middle of the back sags while its feet carry it. */
  sags: number;
  /** How far its hips and shoulders tip toward each other and apart, in radians for the softest back. */
  curls: number;
  /** How high a foot is lifted. */
  lifts: number;
  /** How high the whole body is halfway through a leap, when no foot is on the ground. */
  leaps: number;
  /** How often each leg steps at most, as a share of what legs of its length can do. Fewer steps make longer leaps. */
  often: number;
}

/** What decides how a body runs. */
export interface Build {
  /** How many pairs of legs it goes on. */
  pairs: number;
  /** From its rear hips to its front ones, and the length of its shortest legs, as shares of how wide its back is. */
  long: number;
  high: number;
  /** From 0 for the softest back to 1 for the hardest. */
  stiff: number;
  /** How long its tail is, and how thick its thinnest thigh, as shares of its shortest legs. */
  tail: number;
  thigh: number;
}

/** A leg that a body goes on. */
export interface Stepping {
  /** Which pair it belongs to, counted from the rear. */
  pair: number;
  side: 'left' | 'right';
  /** Where in the rhythm of a walk its step begins, from 0 to 1. */
  begins: number;
}

/** A way to run. To add one, write a file like the others here, and put it in the list in `gaits.ts`. */
export interface Gait {
  /** Whether a body is built to run like this. */
  suits(build: Build): boolean;
  /** Where in the rhythm the step of each leg begins, from 0 to 1. */
  begins(leg: Stepping): number;
  moves: Moves;
  /** How far its back is curled up at this point of the rhythm: from 1, curled, to -1, stretched. */
  curl(now: number): number;
}

/** Moves on the way from some to others. */
export function mixed(from: Moves, to: Moves, share: number): Moves {
  if (share === 0) return from;
  const between = (what: keyof Moves) => from[what] + (to[what] - from[what]) * share;
  return {
    rises: between('rises'),
    sways: between('sways'),
    rolls: between('rolls'),
    twists: between('twists'),
    sags: between('sags'),
    curls: between('curls'),
    lifts: between('lifts'),
    leaps: between('leaps'),
    often: between('often'),
  };
}
