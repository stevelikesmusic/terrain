import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Moves } from './gaits/gait.ts';
import { walk } from './gaits/walk.ts';
import type { Going } from './going.ts';
import { clamp, damp, mix, Spring, smooth } from './numbers.ts';
import { size } from './point.ts';
import { apartBy, at, type Pose, type Rest, type Turn, turned } from './posing.ts';

/** What one leg does now. */
export interface Foot {
  /** How hard it presses on the ground, from 0 to 1. */
  load: number;
  /** How far ahead of its place it is, as a share of its leg. */
  ahead: number;
}

/** The load on each foot, on average, for each share of the time that it is on the ground. */
export const USUAL_LOAD = 0.637;

// How far it moves besides its steps, as shares of the length of its legs, or in radians.
const CROUCHES = { moving: 0.03, run: 0.045 };
/** How much a start lifts its front, and a stop lowers it. */
const LEADS = 0.13;
/** How far it bends into a turn, for each radian a second, and at most. */
const BENDS = 0.16;
const MOST_BEND = 0.45;
const LEANS = 0.05;
const MOST_LEAN = 0.16;
/** How far its front legs alone bend to get its mouth down, as a share of their length. */
const MOST_FRONT = 0.24;
/** How much of all this the neck takes away before it reaches the head. */
const STEADIES = 0.75;

interface Pair {
  z: number;
  up: Spring;
  side: Spring;
  twist: Spring;
}

/** The back of a body on legs: a weight on its feet, which push up, tip and twist the part of it above them. */
export class Back {
  readonly #rest: Rest;
  readonly #legLength: number;
  /** From the rump to the neck. */
  readonly #pairs: Pair[];
  /** 0 when nothing should sway. */
  readonly #lively: number;
  readonly #arch = new Spring(30, 0.6);
  readonly #curl = new Spring(45, 0.9);
  readonly #lead = new Spring(8, 0.6);
  #moves: Moves = walk.moves;
  #crouch = 0;
  #bend = 0;
  #lean = 0;
  readonly #shifts: number;
  /** From 0 for a back that never curls to 1 for the softest. */
  readonly #soft: number;
  /** How far each piece of it tips as it curls up, and how far its hips and shoulders go down with that. */
  readonly #tips: number[];
  readonly #dips: number;
  #idle = 0;

  /** `shifts` is how far it leans to each side as it stands, in metres, and `stiff` how hard it is, from 0 to 1. */
  constructor(
    rest: Rest,
    legLength: number,
    hips: number[],
    { lively, shifts, stiff }: { lively: number; shifts: number; stiff: number },
  ) {
    this.#rest = rest;
    this.#legLength = legLength;
    this.#lively = lively;
    this.#shifts = shifts;
    this.#soft = 1 - stiff;
    this.#pairs = hips.map((z) => ({
      z,
      up: new Spring(40, 0.6),
      side: new Spring(20, 0.6),
      twist: new Spring(28, 0.8),
    }));
    this.#tips = rest.trunk
      .slice(1)
      .map((joint, i) => this.#curls((joint.z + at(rest.trunk, i).z) / 2));
    this.#dips = this.#dipped();
  }

  /**
   * Lets a short time pass. `feet` has the left and right foot of each pair, and `usual` the load they share. `moves` is
   * how far they move it, and `curl` how far it is curled up, from 1 to -1 for stretched.
   */
  go(
    seconds: number,
    going: Going,
    { moving, run, time }: { moving: number; run: number; time: number },
    feet: [Foot, Foot][],
    { usual, moves, curl }: { usual: number; moves: Moves; curl: number },
  ) {
    const lively = this.#lively;
    this.#moves = moves;
    this.#curl.go(curl * moves.curls * this.#soft * moving * lively, seconds);
    let pressed = 0;
    this.#pairs.forEach(({ up, side, twist }, i) => {
      const [left, right] = at(feet, i);
      const press = clamp((left.load + right.load) / (2 * usual) - 1, -1, 1.6) * moving * lively;
      pressed += press / this.#pairs.length;
      up.go(-press, seconds);
      side.go((left.load - right.load) * moving * lively, seconds);
      twist.go((left.ahead - right.ahead) * moving * lively, seconds);
    });
    // Its middle sags while its feet carry it, and stretches while it flies.
    this.#arch.go(pressed, seconds);
    const natural = Math.sqrt(9.81 * this.#legLength);
    const { speed, goalSpeed, yawRate } = going;
    this.#lead.go(clamp((goalSpeed - speed) / natural, -1.2, 1.2), seconds);
    const crouch = CROUCHES.moving * moving + CROUCHES.run * run;
    this.#crouch = damp(this.#crouch, crouch, 6, seconds);
    this.#bend = damp(this.#bend, clamp(yawRate * BENDS, -MOST_BEND, MOST_BEND), 9, seconds);
    const lean = clamp((yawRate * speed * LEANS) / natural, -MOST_LEAN, MOST_LEAN);
    this.#lean = damp(this.#lean, lean, 6, seconds);
    this.#idle = Math.sin(time * 0.8) * (1 - moving) * lively;
  }

  /**
   * `look` is how far the neck turns to look somewhere, and `bow` how far the front legs bend for the mouth to reach the
   * ground, as a share of their length.
   */
  pose(look: Turn, bow = 0): Pick<Pose, 'trunk' | 'turns'> {
    const { trunk } = this.#rest;
    const [lively, steady] = [this.#joints(1, look), this.#joints(0, look)];
    // Beyond the front legs, the neck takes out more and more of what the steps do.
    const front = at(this.#pairs, this.#pairs.length - 1).z;
    const neck = at(trunk, trunk.length - 1).z;
    const share = (z: number) => STEADIES * smooth(front, Math.max(neck, front + 0.05), z);
    const joints = lively.joints.map((joint, i) => {
      const calm = at(steady.joints, i);
      return add(joint, add(calm, joint, -1), share(at(trunk, i).z));
    });
    const kept = this.#asLongAsAtRest(joints);
    // A heavy body has little room below it, so it rides higher when it would sink into the ground.
    const sinks = Math.max(0, ...kept.map(({ y }, i) => at(this.#rest.thick, i) - y));
    const rear = at(this.#pairs, 0).z;
    const room = Math.min(...kept.map(({ y }, i) => y + sinks - at(this.#rest.thick, i)));
    const crouch = Math.max(0, Math.min(bow - MOST_FRONT, room / this.#legLength - MOST_FRONT));
    const bowed = kept.map((joint, i) => {
      const share = smooth(rear, Math.max(front, rear + 0.05), at(trunk, i).z);
      // Past what its front legs can bend, all of it crouches, as far as there is room below.
      const dips = Math.min(bow, MOST_FRONT) * share;
      return { ...joint, y: joint.y + sinks - (dips + crouch) * this.#legLength };
    });
    return { turns: lively.turns, trunk: bowed };
  }

  /** Moves joints toward or away from the middle until each piece between them is as long as it is at rest. */
  #asLongAsAtRest(joints: Point[]): Point[] {
    const { trunk, middle } = this.#rest;
    const kept = [...joints];
    const keep = (from: number, to: number) => {
      const long = size(add(at(trunk, to), at(trunk, from), -1));
      kept[to] = apartBy(long, at(kept, from), { from: at(joints, from), to: at(joints, to) });
    };
    for (let i = middle; i < joints.length - 1; i++) keep(i, i + 1);
    for (let i = middle; i > 0; i--) keep(i, i - 1);
    return kept;
  }

  /** How far the steps lift its rear and its front now, in metres. */
  get rises() {
    const rise = (pair: number) =>
      at(this.#pairs, pair).up.value * this.#moves.rises * this.#legLength;
    return { rear: rise(0), front: rise(this.#pairs.length - 1) };
  }

  /** How far a hip on this side is lifted by the weight on the other one. */
  hipRise(pair: number, x: number) {
    return at(this.#pairs, pair).side.value * this.#moves.rolls * x;
  }

  #joints(steps: number, look: Turn) {
    const { trunk, middle } = this.#rest;
    const [rump, neck] = [at(trunk, 0).z, at(trunk, trunk.length - 1).z];
    const long = Math.max(0.1, neck - rump);
    const front = at(this.#pairs, this.#pairs.length - 1).z;
    const curl = steps * this.#curl.value;
    const turns = trunk.slice(1).map((joint, i): Turn => {
      const z = (joint.z + at(trunk, i).z) / 2;
      const share = clamp((2 * z) / long, -1, 1);
      const inNeck = smooth(front, Math.max(neck, front + 0.05), z);
      return {
        yaw:
          this.#bend * share -
          steps * this.#between(z, 'twist') * this.#moves.twists +
          look.yaw * inNeck,
        pitch:
          this.#lead.value * LEADS +
          steps * this.#arch.value * this.#moves.sags * share -
          curl * at(this.#tips, i) +
          look.pitch * inNeck,
      };
    });
    const joints: Point[] = [...trunk];
    const step = (from: number, to: number) => {
      const line = {
        x: 0,
        y: at(trunk, to).y - at(trunk, from).y,
        z: at(trunk, to).z - at(trunk, from).z,
      };
      const way = turned(line, at(turns, Math.min(from, to)));
      const { x, y, z } = at(joints, from);
      joints[to] = { x: x + way.x, y: y + way.y, z: z + way.z };
    };
    for (let i = middle; i < trunk.length - 1; i++) step(i, i + 1);
    for (let i = middle; i > 0; i--) step(i, i - 1);
    const length = this.#legLength;
    const raised = curl * this.#dips;
    return {
      turns,
      joints: joints.map(({ x, y, z }, i): Point => {
        const from = at(trunk, i).z;
        const sway = steps * this.#between(from, 'side') * this.#moves.sways;
        const rise = steps * this.#between(from, 'up') * this.#moves.rises - this.#crouch;
        return {
          x: x + sway * length + this.#idle * this.#shifts + this.#lean * y,
          y: y + rise * length + raised,
          z,
        };
      }),
    };
  }

  /** How far this place tips when the back curls up: the front down, the rear up, and the neck less and less. */
  #curls(z: number) {
    const [rear, front] = [at(this.#pairs, 0).z, at(this.#pairs, this.#pairs.length - 1).z];
    const neck = at(this.#rest.trunk, this.#rest.trunk.length - 1).z;
    const ahead = clamp((2 * (z - rear)) / Math.max(0.1, front - rear) - 1, -1, 1);
    return ahead * (1 - smooth(front, Math.max(neck, front + 0.05), z));
  }

  /** How far its hips and shoulders go down as its back curls up by one radian. It is held up by them, not by its middle. */
  #dipped() {
    const { trunk, middle } = this.#rest;
    const dip = ({ z: hip }: Pair) => {
      const way = Math.sign(hip - at(trunk, middle).z);
      let metres = 0;
      for (let i = middle; at(trunk, i + way) && (at(trunk, i).z - hip) * way < 0; i += way) {
        const [from, to] = [at(trunk, i).z, at(trunk, i + way).z];
        const end = way > 0 ? Math.min(to, hip) : Math.max(to, hip);
        metres += (end - from) * this.#curls((from + to) / 2);
      }
      return metres;
    };
    return (dip(at(this.#pairs, 0)) + dip(at(this.#pairs, this.#pairs.length - 1))) / 2;
  }

  /** What the pairs of legs do to a place between them. */
  #between(z: number, what: 'up' | 'side' | 'twist'): number {
    const pairs = this.#pairs;
    const next = pairs.findIndex((pair) => pair.z >= z);
    if (next === 0) return at(pairs, 0)[what].value;
    if (next < 0) return at(pairs, pairs.length - 1)[what].value;
    const [behind, ahead] = [at(pairs, next - 1), at(pairs, next)];
    return mix(behind[what].value, ahead[what].value, (z - behind.z) / (ahead.z - behind.z));
  }
}
