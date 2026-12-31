import type { Place } from '@terrain/shared/movement/walk.ts';
import { Distance } from './distance.ts';
import { heightToSee } from './over-ground.ts';

interface Point {
  x: number;
  y: number;
  z: number;
}

export interface CameraPlace {
  /** It looks at this height above the creature's feet, from this far away. */
  looksAtMetres: number;
  awayMetres: number;
}
const USUAL_PLACE: CameraPlace = { looksAtMetres: 1.5, awayMetres: 7 };
const LEAST_ABOVE_GROUND = 0.5;
/** Metres between the creature and the eye at its closest, whichever way the creature turns. */
const CLEAR_OF_BODY = 0.6;
/** Metres that it keeps from the surface of water, so that no picture is half in it. */
const CLEAR_OF_SURFACE = 0.2;
/** How steeply it looks down, in radians. */
const USUAL_TILT = 0.12;
const LEAST_TILT = -0.1;
/** The same behind a creature that floats with this many metres of water below it: from there, it can look up at it. */
const LEAST_AFLOAT = { tilt: -0.6, metres: 1 };
const MOST_TILT = 1.2;
/** All the way out, it looks down this much more, over the grass and bushes in between. */
const FARTHER_TILT = 0.2;
/** All the way out, it sees the body from this share of the height it looks at, down from there. */
const SEEN_BELOW = 0.7;
/** How eagerly it swings behind a walking creature, for each second. */
const SWING = 0.8;

/** The camera behind the player's creature. Players turn it, and it slowly swings behind a creature that walks. */
export class FollowCamera {
  #looking = 0;
  #tilt = USUAL_TILT;
  #under = false;
  #looksAtMetres: number;
  #distance: Distance;

  constructor(place = USUAL_PLACE) {
    this.#looksAtMetres = place.looksAtMetres;
    this.#distance = new Distance(place.awayMetres, place.awayMetres / 2);
  }

  /**
   * Goes as far away as it takes to see a creature of this length and height, in metres. `reach` is how far it gets
   * from where it stands, to the front or the back.
   */
  fit({ long, high, reach = long }: { long: number; high: number; reach?: number }) {
    this.#looksAtMetres = 0.25 + high * 0.75;
    this.#distance = this.#distance.resized(2.2 + long * 0.7 + high * 1.3, reach + CLEAR_OF_BODY);
  }

  /** Comes this many times closer, over the next moments, as far as the body allows. */
  closer(times: number) {
    this.#distance.closer(times);
  }

  /** The heading that the camera looks along. */
  get looking() {
    return this.#looking;
  }

  /** Lets time pass. `walking` is the heading of the creature while it walks, and undefined while it stands. */
  turn(seconds: number, look: { right: number; up: number }, walking: number | undefined) {
    this.#distance.pass(seconds);
    this.#looking -= look.right;
    this.#tilt = Math.max(LEAST_AFLOAT.tilt, Math.min(MOST_TILT, this.#tilt - look.up));
    const isLooking = look.right !== 0 || look.up !== 0;
    if (walking === undefined || isLooking) return;
    const apart = walking - this.#looking;
    const shortWay = Math.atan2(Math.sin(apart), Math.cos(apart));
    // Where a turn at a speed of SWING * sin(apart) ends up. Being exact, it is the same however long a frame takes.
    const left = 2 * Math.atan(Math.tan(shortWay / 2) * Math.exp(-SWING * seconds));
    this.#looking += shortWay - left;
  }

  /**
   * Where the camera is, and what it looks at, for a creature here. Without a height `y`, it stands on the ground.
   * `waterAt` is the height of any water's surface.
   */
  behind(
    { x, z, y }: Place & { y?: number },
    groundAt: (x: number, z: number) => { height: number },
    waterAt?: (x: number, z: number) => number | undefined,
  ): { from: Point; at: Point } {
    const looksAtMetres = this.#looksAtMetres;
    const { metres: awayMetres, farther } = this.#distance;
    const ground = groundAt(x, z).height;
    const at = { x, y: (y ?? ground) + looksAtMetres, z };
    const free = Math.min(1, Math.max(0, at.y - looksAtMetres - ground) / LEAST_AFLOAT.metres);
    const least = LEAST_TILT + (LEAST_AFLOAT.tilt - LEAST_TILT) * free;
    this.#tilt = Math.max(least, this.#tilt);
    const tilt = Math.min(MOST_TILT, this.#tilt + farther * FARTHER_TILT);
    const across = Math.cos(tilt) * awayMetres;
    const from = {
      x: x - Math.sin(this.#looking) * across,
      y: at.y + Math.sin(tilt) * awayMetres,
      z: z - Math.cos(this.#looking) * across,
    };
    const floor = groundAt(from.x, from.z).height + LEAST_ABOVE_GROUND;
    // From farther away, more of the body has to show over a crest.
    const seen = { ...at, y: at.y - farther * looksAtMetres * SEEN_BELOW };
    const inSight = heightToSee(seen, from, groundAt, LEAST_ABOVE_GROUND);
    from.y = this.#clearOfWater(Math.max(from.y, inSight), floor, waterAt?.(from.x, from.z));
    return { from, at };
  }

  /**
   * This height, or the nearest one that is clear of the water's surface. It changes sides only once it is well past
   * the other, so that a creature that bobs does not take it in and out.
   */
  #clearOfWater(y: number, floor: number, level: number | undefined): number {
    if (level === undefined) {
      this.#under = false;
      return y;
    }
    const [over, below] = [level + CLEAR_OF_SURFACE, level - CLEAR_OF_SURFACE];
    if (y > over) this.#under = false;
    if (y < below) this.#under = true;
    // Too shallow to get under.
    if (below < floor) this.#under = false;
    return this.#under ? Math.min(y, below) : Math.max(y, over);
  }
}
