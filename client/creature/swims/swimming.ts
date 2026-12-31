import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Leg } from '../leg.ts';
import { damp, mix, smooth } from '../numbers.ts';
import { at, type Pose, type Rest, turned } from '../posing.ts';
import { Lying } from './lying.ts';
import { type Held, Strokes, type Water } from './strokes.ts';
import { Wave } from './wave.ts';

/** It swims with all it has from this speed on, in metres a second. */
const FULL_SPEED = 2;
/** How eagerly its effort follows its speed. In a turn straight round, the speed goes through nothing for a moment. */
const EAGER = 6;
/** How far a body one metre long goes up and down as it floats, in metres, and how often in a second. */
const BOBS = { metres: 0.018, often: 0.28 };

/** What a body does in the water: how it strokes, waves, bobs and holds up its head. On land it changes nothing. */
export class Swimming {
  readonly #wave: Wave;
  readonly #lying: Lying;
  readonly #middle: number;
  /** Whether it winds by itself as it goes. Then a wave is only needed while it stays in one place. */
  readonly #winds: boolean;
  /** Without legs, there are none. */
  readonly #strokes: Strokes | undefined;
  readonly #lively: number;
  readonly #bob: number;
  /** Followed in two steps, so that it never begins to change with a jerk. */
  #wish = 0;
  #effort = 0;
  #waves = 0;
  #bobs = 0;

  /** `lively` is from 0 to 1 how far it moves without going anywhere. */
  constructor(
    rest: Rest,
    how: { stiff: number; winds: boolean; legs: readonly Leg[]; lively: number },
  ) {
    this.#middle = rest.middle;
    this.#wave = new Wave(rest, how.stiff);
    this.#lying = new Lying(rest);
    this.#winds = how.winds;
    if (how.legs.length > 0)
      this.#strokes = new Strokes(how.legs, {
        back: rest.volumes.filter(({ of }) => of === 'trunk'),
        tail: rest.tailLong,
        lay: (hip, nose) => this.#lying.place(hip, nose),
      });
    const long = at(rest.trunk, rest.trunk.length - 1).z - at(rest.trunk, 0).z;
    this.#lively = how.lively;
    this.#bob = BOBS.metres * Math.sqrt(Math.max(0.1, long)) * how.lively;
  }

  /** How often it has pushed with its legs until now. */
  get pushes() {
    return this.#strokes?.pushes ?? 0;
  }

  /** Lets a short time pass at this speed, turning to its left by so much a second. */
  go(seconds: number, speed: number, turning: number) {
    this.#wish = damp(this.#wish, smooth(0, FULL_SPEED, speed), EAGER, seconds);
    this.#effort = damp(this.#effort, this.#wish, EAGER, seconds);
    this.#strokes?.go(seconds, { effort: this.#effort, speed, turning });
    this.#waves += this.#wave.oftenAt(speed) * seconds;
    this.#bobs += BOBS.often * seconds;
  }

  /** What the water makes of a pose. */
  pose(pose: Pose, { afloat, surface }: Water): Pose {
    if (afloat === 0) return pose;
    const effort = this.#effort;
    const body = this.#strokes?.way.body;
    const waves = this.#winds ? 1 - effort : mix(1, body?.waves ?? 1, effort);
    let bent = this.#wave.bend(pose, this.#waves, effort, afloat * waves);
    if (body && !this.#winds) bent = this.#lying.down(bent, body.nose * effort, afloat);
    const strokes = this.#strokes?.carries(effort * afloat * this.#lively);
    const slow = this.#strokes ? 1 - effort : 1;
    const bob = this.#bob * afloat * slow * Math.sin(2 * Math.PI * this.#bobs);
    const by = { x: 0, y: bob + (strokes?.up ?? 0), z: strokes?.ahead ?? 0 };
    const turn = { yaw: strokes?.yaw ?? 0, pitch: 0 };
    const middle = at(bent.trunk, this.#middle);
    const moved = (joint: Point) => add(add(middle, by), turned(add(joint, middle, -1), turn));
    return {
      ...bent,
      trunk: this.#lying.headOut(bent.trunk.map(moved), surface, afloat),
      turns: bent.turns.map((one) => ({ ...one, yaw: one.yaw + turn.yaw })),
      tail: bent.tail.map(moved),
    };
  }

  /** How much higher a hip this far to the left is, as the body rolls with its strokes. */
  hipRise(x: number, { afloat }: Water) {
    return x * (this.#strokes?.carries(this.#effort * afloat * this.#lively).roll ?? 0);
  }

  /** How a leg is held whose ankle would be here on land, and which hangs from this hip. */
  hold(leg: Leg, hip: Point, onLand: Point, water: Water): Held {
    return (
      this.#strokes?.hold(leg, hip, onLand, { ...water, effort: this.#effort }) ?? {
        at: onLand,
        bend: leg.bend,
        toes: 0,
      }
    );
  }
}
