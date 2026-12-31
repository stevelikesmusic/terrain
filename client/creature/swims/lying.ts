import { add, type Point } from '@terrain/shared/movement/point.ts';
import { clamp } from '../numbers.ts';
import { apartBy, at, type Pose, type Rest, turned } from '../posing.ts';

/** How far the neck is above the surface at least, as a share of the head's own size. */
const HEAD_OUT = 0.5;
/** How much of its slope a tail loses that trails in the water. */
const TRAILS = 0.75;
/** A body turns no further than this to lie down in the water, in radians. */
const MOST = 1.2;

/** How a body on legs lies in the water: stretched out, with its nose up by so much, and its tail behind it. */
export class Lying {
  readonly #rest: Rest;
  /** How steep its back is on land, from the rump to its middle. */
  readonly #slope: number;

  constructor(rest: Rest) {
    this.#rest = rest;
    const [rump, middle] = [at(rest.trunk, 0), at(rest.trunk, Math.max(1, rest.middle))];
    this.#slope = Math.atan2(middle.y - rump.y, middle.z - rump.z);
  }

  /** Where a place on the resting body is once it lies in the water. */
  place(place: Point, nose: number): Point {
    const middle = at(this.#rest.trunk, this.#rest.middle);
    return add(middle, turned(add(place, middle, -1), { yaw: 0, pitch: this.#pitch(nose) }));
  }

  /** How far it turns to lie down. */
  #pitch(nose: number) {
    return clamp(nose - this.#slope, -MOST, MOST);
  }

  /** Turns the whole body about its middle, so much of the way from how it stands. */
  down(pose: Pose, nose: number, amount: number): Pose {
    const pitch = this.#pitch(nose) * amount;
    const middle = at(pose.trunk, this.#rest.middle);
    const lay = (joint: Point) => add(middle, turned(add(joint, middle, -1), { yaw: 0, pitch }));
    const trunk = pose.trunk.map(lay);
    let [last, was] = [at(trunk, 0), at(pose.trunk, 0)];
    const tail = pose.tail.map((joint) => {
      const { x, y, z } = add(joint, was, -1);
      was = joint;
      const across = Math.hypot(x, z);
      const long = Math.hypot(across, y);
      const steep = Math.atan2(y, across) * (1 - TRAILS * amount);
      const each = (Math.cos(steep) * long) / (across || 1);
      last = add(last, { x: x * each, y: Math.sin(steep) * long, z: z * each });
      return last;
    });
    const turns = pose.turns.map((turn) => ({ ...turn, pitch: turn.pitch + pitch }));
    return { ...pose, trunk, turns, tail };
  }

  /** Lifts the front of the back, more and more toward the neck, until the head is out of the water. */
  headOut(trunk: Point[], surface: number, afloat: number): Point[] {
    const last = trunk.length - 1;
    const { middle, headThick } = this.#rest;
    const deep = (surface + HEAD_OUT * headThick - at(trunk, last).y) * afloat;
    if (deep <= 0 || middle === last) return trunk;
    const kept = trunk.slice(0, middle + 1);
    for (let i = middle; i < last; i++) {
      const lifted = (joint: number) => {
        const part = (joint - middle) / (last - middle);
        return add(at(trunk, joint), { x: 0, y: 1, z: 0 }, deep * part ** 2);
      };
      const [from, to] = [at(trunk, i), at(trunk, i + 1)];
      const long = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      kept.push(apartBy(long, at(kept, i), { from: lifted(i), to: lifted(i + 1) }));
    }
    return kept;
  }
}
