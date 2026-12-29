import type { Design } from '@terrain/shared/design/format.ts';

export interface Point {
  x: number;
  y: number;
  z: number;
}

/** A rounded piece of a body that narrows evenly from one end to the other. Sizes are metres. */
export interface Volume {
  of: 'trunk' | 'head' | 'tail' | 'thigh' | 'shin' | 'foot';
  /** Which leg it belongs to, such as `4 left`. */
  limb?: string;
  from: Point;
  to: Point;
  fromRadius: number;
  toRadius: number;
  /** Height as a share of width. */
  tall: number;
}

export interface StandingLeg {
  id: number;
  side: 'left' | 'right';
  hip: Point;
  knee: Point;
  ankle: Point;
  /** Whether it stands, or hangs because it can't reach the ground. */
  onGround: boolean;
}

/** An adult body at rest on level ground at y = 0, looking along +z. */
export interface StandingBody {
  volumes: Volume[];
  legs: StandingLeg[];
  carriedBy: 'legs' | 'belly';
  weightAt: Point;
}

export function standing(_design: Design): StandingBody {
  throw new Error('Not built yet');
}
