import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Leg } from '../leg.ts';
import { damp, mix, share, smooth } from '../numbers.ts';
import { apartBy, at, type Pose, type Rest } from '../posing.ts';
import { paddled, strokesPerSecond } from './paddle.ts';
import { Wave } from './wave.ts';

/** It swims with all it has from this speed on, in metres a second. */
const FULL_SPEED = 2;
/** How eagerly its effort follows its speed. In a turn straight round, the speed goes through nothing for a moment. */
const EAGER = 3;
/** How far a body one metre long goes up and down as it floats, in metres, and how often in a second. */
const BOBS = { metres: 0.018, often: 0.28 };
/** How far the neck is above the surface at least, as a share of the head's own size. */
const HEAD_OUT = 0.5;
/** Legs that step first also let go of the ground first. The others follow when so much of the way is over. */
const FOLLOWS = 0.6;

/** The water where a body is now. */
export interface Water {
  /** How far it carries the body, from 0 to 1. */
  afloat: number;
  /** The height of the surface in the creature's own space. */
  surface: number;
}

/** What a body does in the water: how it paddles, waves, bobs and holds up its head. On land it changes nothing. */
export class Swimming {
  readonly #rest: Rest;
  readonly #wave: Wave;
  /** Whether it winds by itself as it goes. Then a wave is only needed while it stays in one place. */
  readonly #winds: boolean;
  readonly #legLength: number;
  readonly #bob: number;
  #effort = 0;
  #strokes = 0;
  #waves = 0;
  #bobs = 0;

  /** `lively` is from 0 to 1 how far it moves without going anywhere. */
  constructor(
    rest: Rest,
    how: { stiff: number; winds: boolean; legLength: number; lively: number },
  ) {
    this.#rest = rest;
    this.#wave = new Wave(rest, how.stiff);
    this.#winds = how.winds;
    this.#legLength = how.legLength;
    const long = at(rest.trunk, rest.trunk.length - 1).z - at(rest.trunk, 0).z;
    this.#bob = BOBS.metres * Math.sqrt(Math.max(0.1, long)) * how.lively;
  }

  /** Lets a short time pass at this speed. */
  go(seconds: number, speed: number) {
    this.#effort = damp(this.#effort, smooth(0, FULL_SPEED, speed), EAGER, seconds);
    if (this.#legLength > 0)
      this.#strokes += strokesPerSecond(this.#legLength, this.#effort) * seconds;
    this.#waves += this.#wave.oftenAt(speed) * seconds;
    this.#bobs += BOBS.often * seconds;
  }

  /** What the water makes of a pose. */
  pose(pose: Pose, { afloat, surface }: Water): Pose {
    if (afloat === 0) return pose;
    const waves = this.#winds ? 1 - this.#effort : 1;
    const bent = this.#wave.bend(pose, this.#waves, this.#effort, afloat * waves);
    const up = this.#bob * afloat * Math.sin(2 * Math.PI * this.#bobs);
    const raised = ({ x, y, z }: Point) => ({ x, y: y + up, z });
    const trunk = this.#headOut(bent.trunk.map(raised), surface, afloat);
    return { ...bent, trunk, tail: bent.tail.map(raised) };
  }

  /** Where the ankle of a leg is that would be here on the ground, and hangs from this hip. */
  ankle(leg: Leg, hip: Point, onGround: Point, { afloat }: Water): Point {
    const waits = leg.begins * FOLLOWS;
    const free = smooth(waits, waits + 1 - FOLLOWS / 2, afloat);
    if (free === 0) return onGround;
    const { y, z } = paddled(share(this.#strokes + leg.begins), leg.long, this.#effort);
    return {
      x: mix(onGround.x, hip.x + leg.ankle.x - leg.hip.x, free),
      y: mix(onGround.y, hip.y + y, free),
      z: mix(onGround.z, hip.z + z, free),
    };
  }

  /** Lifts the front of the back, more and more toward the neck, until the head is out of the water. */
  #headOut(trunk: Point[], surface: number, afloat: number): Point[] {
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
