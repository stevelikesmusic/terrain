import type { Point } from '@terrain/shared/movement/point.ts';
import { clamp, mix, Spring, soft } from './numbers.ts';
import { at, type Rest, type Turn } from './posing.ts';

/** How eagerly the root and the tip of a tail of this length follow. A longer one is slower, and a shorter one quicker. */
const EAGER = { root: 19, tip: 10, atMetres: 0.9 };
/** How far one link bends away from the one before it at most, in radians. */
const MOST_BEND = 0.85;
/** How far each link swings by itself, standing and walking, and how fast, in radians and radians a second. */
const SWINGS = { standing: 0.1, moving: 0.08 };
const SWING_SPEED = { standing: 1.5, moving: 4 };

/** A chain of links on springs, heavier and slower toward the tip, so that moves travel down it and go on after a stop. */
export class Tail {
  readonly #rest: Rest;
  readonly #lively: number;
  /** How quickly it swings by itself. A long tail takes its time. */
  readonly #quick: number;
  readonly #links: { yaw: Spring; pitch: Spring }[];
  #phase = 0;

  /** `yaw` is which way its body faces in the world. */
  constructor(rest: Rest, yaw: number, lively: number) {
    this.#rest = rest;
    this.#lively = lively;
    const quick = clamp(Math.sqrt(EAGER.atMetres / (rest.tailLong || 1)), 0.6, 1.5);
    this.#quick = Math.min(1, quick);
    this.#links = rest.tail.map((_, i) => {
      const eager = quick * mix(EAGER.root, EAGER.tip, i / Math.max(1, rest.tail.length - 1));
      const link = { yaw: new Spring(eager, 0.5), pitch: new Spring(eager, 0.5) };
      link.yaw.value = yaw;
      return link;
    });
  }

  /** Lets a short time pass, with its root turned like this in the world. */
  go(seconds: number, root: Turn, moving: number) {
    this.#phase += mix(SWING_SPEED.standing, SWING_SPEED.moving, moving) * this.#quick * seconds;
    let { yaw, pitch } = root;
    this.#links.forEach((link, i) => {
      // It begins in the middle, and grows softly from nothing.
      const swing = Math.sin(this.#phase - i * 0.75) * Math.min(1, this.#phase / 3);
      const wide = mix(SWINGS.standing, SWINGS.moving, moving) * this.#lively;
      yaw += soft(link.yaw.go(yaw + swing * wide, seconds) - yaw, MOST_BEND);
      pitch += soft(link.pitch.go(pitch, seconds) - pitch, MOST_BEND / 2);
    });
  }

  /** Its joints behind this root, seen by a creature that faces this way. It lies on the ground where it reaches it. */
  joints(rump: Point, root: Turn, facing: number): Point[] {
    let from = rump;
    let [yaw, pitch] = [root.yaw, root.pitch];
    return this.#links.map((link, i) => {
      const { long, drops, radius } = at(this.#rest.tail, i);
      yaw += soft(link.yaw.value - yaw, MOST_BEND);
      pitch += soft(link.pitch.value - pitch, MOST_BEND / 2);
      const wished = from.y - Math.sin(drops + pitch) * long;
      const y = clamp(Math.max(wished, Math.min(from.y, radius)), from.y - long, from.y + long);
      const back = Math.sqrt(long ** 2 - (y - from.y) ** 2);
      const turn = yaw - facing;
      from = { x: from.x - Math.sin(turn) * back, y, z: from.z - Math.cos(turn) * back };
      return from;
    });
  }
}
