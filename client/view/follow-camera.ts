import type { Place } from '@terrain/shared/movement/walk.ts';

interface Point {
  x: number;
  y: number;
  z: number;
}

/** It looks at this height above the creature's feet, from this far away. */
const LOOKS_AT_METRES = 1.5;
const AWAY_METRES = 7;
const LEAST_ABOVE_GROUND = 0.5;
/** How steeply it looks down, in radians. */
const USUAL_TILT = 0.12;
const LEAST_TILT = -0.1;
const MOST_TILT = 1.2;
/** How eagerly it swings behind a walking creature, for each second. */
const SWING = 0.8;

/** The camera behind the player's creature. Players turn it, and it slowly swings behind a creature that walks. */
export class FollowCamera {
  #looking = 0;
  #tilt = USUAL_TILT;

  /** The heading that the camera looks along. */
  get looking() {
    return this.#looking;
  }

  /** Lets time pass. `walking` is the heading of the creature while it walks, and undefined while it stands. */
  turn(seconds: number, look: { right: number; up: number }, walking: number | undefined) {
    this.#looking -= look.right;
    this.#tilt = Math.max(LEAST_TILT, Math.min(MOST_TILT, this.#tilt - look.up));
    const isLooking = look.right !== 0 || look.up !== 0;
    if (walking === undefined || isLooking) return;
    const apart = walking - this.#looking;
    const shortWay = Math.atan2(Math.sin(apart), Math.cos(apart));
    // Where a turn at a speed of SWING * sin(apart) ends up. Being exact, it is the same however long a frame takes.
    const left = 2 * Math.atan(Math.tan(shortWay / 2) * Math.exp(-SWING * seconds));
    this.#looking += shortWay - left;
  }

  /** Where the camera is, and what it looks at, for a creature here. */
  behind(
    { x, z }: Place,
    groundAt: (x: number, z: number) => { height: number },
  ): { from: Point; at: Point } {
    const at = { x, y: groundAt(x, z).height + LOOKS_AT_METRES, z };
    const across = Math.cos(this.#tilt) * AWAY_METRES;
    const from = {
      x: x - Math.sin(this.#looking) * across,
      y: at.y + Math.sin(this.#tilt) * AWAY_METRES,
      z: z - Math.cos(this.#looking) * across,
    };
    from.y = Math.max(from.y, groundAt(from.x, from.z).height + LEAST_ABOVE_GROUND);
    return { from, at };
  }
}
