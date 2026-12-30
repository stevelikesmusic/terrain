import { Quaternion, Vector3 } from 'three/webgpu';

export const RIGHTWARD = new Vector3(1, 0, 0);
export const UP = new Vector3(0, 1, 0);
export const FORWARD = new Vector3(0, 0, 1);

export const mix = (a: number, b: number, share: number) => a + (b - a) * share;
export const clamp = (x: number, least: number, most: number) => Math.min(most, Math.max(least, x));
/** 0 up to `a`, 1 from `b`, and smooth between them. */
export const smooth = (a: number, b: number, x: number) => {
  const share = clamp((x - a) / (b - a), 0, 1);
  return share * share * (3 - 2 * share);
};
/** The share of a cycle that is over: the part after the point. */
export const share = (x: number) => x - Math.floor(x);
/** The same angle, between half a turn to the left and half a turn to the right. */
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** A limit that is approached, never hit. */
export const soft = (x: number, limit: number) => limit * Math.tanh(x / limit);
/** Moves toward a goal, and does the same in two short steps as in a long one. */
export const damp = (from: number, to: number, eager: number, seconds: number) =>
  from + (to - from) * (1 - Math.exp(-eager * seconds));

export const vector = ([x = 0, y = 0, z = 0]: readonly number[]) => new Vector3(x, y, z);
export const turnAbout = (axis: Vector3, angle: number) =>
  new Quaternion().setFromAxisAngle(axis, angle);

/** One of a list that is known to be there. */
export function one<T>(list: readonly T[], i: number): T {
  const found = list[i];
  if (found === undefined) throw new RangeError(`There is no number ${i} of ${list.length}`);
  return found;
}

/** A value with weight: it overshoots and settles. It takes only short steps, or it flies apart. */
export class Spring {
  value = 0;
  #speed = 0;
  readonly #eager: number;
  readonly #damping: number;

  constructor(eager: number, damping: number) {
    this.#eager = eager;
    this.#damping = damping;
  }

  go(to: number, seconds: number, push = 0): number {
    const eager = this.#eager;
    this.#speed +=
      ((to - this.value) * eager * eager - 2 * this.#damping * eager * this.#speed + push) *
      seconds;
    this.value += this.#speed * seconds;
    return this.value;
  }
}

/** Follows something that moves evenly, a little behind, without ever starting or stopping in a jerk. */
export class Chase {
  value: number;
  speed = 0;
  readonly #eager: number;

  constructor(value: number, eager: number) {
    this.value = value;
    this.#eager = eager;
  }

  /** How far it will have come after this long, if what it follows goes on at this speed. */
  after(seconds: number, to: number, toSpeed: number): number {
    const behind = this.value - to;
    const changing = this.speed - toSpeed + this.#eager * behind;
    return (
      toSpeed * seconds + (behind + changing * seconds) * Math.exp(-this.#eager * seconds) - behind
    );
  }

  /** What it follows is now at `to`, and came there at this speed. */
  go(seconds: number, to: number, toSpeed: number) {
    const behind = this.value - (to - toSpeed * seconds);
    const changing = this.speed - toSpeed + this.#eager * behind;
    const left = Math.exp(-this.#eager * seconds);
    this.value = to + (behind + changing * seconds) * left;
    this.speed = toSpeed + (changing - this.#eager * (behind + changing * seconds)) * left;
  }
}
