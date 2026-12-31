import { type Body, BONE, PAW_HEIGHT } from './body.ts';
import { Feet } from './feet.ts';
import type { Going } from '../creature/going.ts';
import { Limbs } from './limbs.ts';
import {
  clamp,
  damp,
  FORWARD,
  mix,
  one,
  RIGHTWARD,
  Spring,
  smooth,
  soft,
  turnAbout,
  UP,
} from '../creature/numbers.ts';
import type { Rig } from './rig.ts';

const GRAVITY = 9.81;

/** The trunk of a body on legs: a weight on its feet, which they push up, tip and bend with every step. */
export class Legged {
  readonly feet: Feet;
  readonly #body: Body;
  readonly #rig: Rig;
  readonly #limbs: Limbs;
  readonly #groundAt: (x: number, z: number) => number;
  readonly #heave = new Spring(5.5, 0.6);
  readonly #rock = new Spring(6, 0.6);
  readonly #tip = new Spring(6, 0.7);
  readonly #flex = new Spring(17, 0.75);
  readonly #lead = new Spring(8, 0.6);
  readonly #drop = new Spring(26, 0.95);
  #run = 0;
  #crouch = 0;
  #ground: number;
  #pitch = 0;
  #roll = 0;
  #bend = 0;
  #tooHigh = 0;

  constructor(body: Body, rig: Rig, groundAt: (x: number, z: number) => number, going: Going) {
    this.#body = body;
    this.#rig = rig;
    this.#groundAt = groundAt;
    this.#ground = groundAt(going.x, going.z);
    this.feet = new Feet(body, groundAt, going);
    this.#limbs = new Limbs(body, rig, this.feet, groundAt);
  }

  /** Lets a short time pass for the feet and the trunk, and tells the rest of the body how they go. */
  go(seconds: number, going: Going, time: number, breath: number) {
    const { legLength, legs } = this.#body;
    const rig = this.#rig;
    const { yaw, yawRate, speed, goalSpeed, forward, aside } = going;
    const natural = Math.sqrt(GRAVITY * legLength);
    const pace = speed / natural;
    this.#run = damp(this.#run, smooth(0.62, 1.15, pace), 5, seconds);
    const run = this.#run;
    const moving = smooth(0.02, 0.25, pace);

    const footing = this.feet.go(seconds, going, pace, run);
    const foot = (i: number) => one(this.feet.feet, i);
    const [frontLeft, frontRight, hindLeft, hindRight] = [foot(0), foot(1), foot(2), foot(3)];

    // Whatever the feet carry beyond its weight throws it up, and it falls when they leave the ground.
    const usual = legs.length * (footing.isMoving ? footing.down : 1) * 0.637;
    const push = (GRAVITY * moving) / usual;
    const heave = soft(
      this.#heave.go(0, seconds, push * (footing.load - usual) * mix(0.9, 0.85, run)),
      0.1 * legLength,
    );
    const rock = soft(
      this.#rock.go(0, seconds, -push * footing.frontLoad * mix(1.6, 2.6, run)),
      0.18,
    );
    const tip = soft(this.#tip.go(0, seconds, push * footing.leftLoad * mix(0.55, 0.35, run)), 0.1);
    const gather = (hindLeft.ahead + hindRight.ahead - frontLeft.ahead - frontRight.ahead) / 2;
    const flex = this.#flex.go(clamp(gather * mix(0.1, 0.42, run), -0.3, 0.3), seconds);
    // It leans into a start and sits back into a stop.
    const lead = this.#lead.go(clamp((goalSpeed - speed) / natural, -1.2, 1.2), seconds);

    const [front, hind] = [one(legs, 0).hipZ, one(legs, 2).hipZ];
    const groundUnder = (z: number) =>
      this.#groundAt(going.x + forward.x * z, going.z + forward.z * z);
    const [frontGround, hindGround] = [groundUnder(front), groundUnder(hind)];
    const slope = -Math.atan2(frontGround - hindGround, front - hind) * 0.85;
    this.#crouch = damp(this.#crouch, legLength * (0.03 * moving + 0.055 * run), 6, seconds);
    this.#ground = damp(this.#ground, (frontGround + hindGround) / 2, 14, seconds);
    this.#pitch = damp(this.#pitch, slope, 9, seconds);
    this.#bend = damp(this.#bend, clamp(yawRate * 0.16, -0.42, 0.42), 5, seconds);
    this.#roll = damp(this.#roll, clamp(-yawRate * pace * 0.1, -0.2, 0.2), 5, seconds);
    const height = this.#ground - this.#crouch + heave;
    const sink = this.#sink(seconds, going, height, this.#pitch + rock);

    const trunk = turnAbout(UP, yaw)
      .multiply(turnAbout(RIGHTWARD, this.#pitch + rock + lead * 0.06))
      .multiply(turnAbout(FORWARD, this.#roll + tip));
    const loins = rig.joint(BONE.loins).applyAxisAngle(UP, yaw);
    const idle = Math.sin(time * 0.7) * 0.006 * (1 - moving);
    loins.x += going.x;
    loins.y += height - sink - Math.abs(lead) * 0.02 * legLength + breath * 0.004;
    loins.z += going.z;
    loins.addScaledVector(aside, idle - tip * 0.28 * legLength);
    rig.put(BONE.loins, loins, trunk);

    // The side whose leg reaches forward goes with it, and the side that carries is higher.
    const bend = this.#bend;
    const hipTwist = (hindLeft.ahead - hindRight.ahead) * mix(0.3, 0.16, run);
    const hipRoll = (hindLeft.load - hindRight.load) * 0.045 * moving;
    const chestTwist = (frontLeft.ahead - frontRight.ahead) * mix(0.2, 0.1, run);
    const chestRoll = (frontLeft.load - frontRight.load) * 0.035 * moving;
    rig.hang(
      BONE.hips,
      turnAbout(UP, -bend * 0.55 - hipTwist)
        .multiply(turnAbout(RIGHTWARD, -flex * 1.15))
        .multiply(turnAbout(FORWARD, hipRoll)),
    );
    rig.hang(
      BONE.back,
      turnAbout(UP, bend * 0.4 - chestTwist * 0.4).multiply(turnAbout(RIGHTWARD, flex * 0.5)),
    );
    rig.hang(
      BONE.chest,
      turnAbout(UP, bend * 0.45 - chestTwist * 0.6)
        .multiply(turnAbout(RIGHTWARD, flex * 0.6))
        .multiply(turnAbout(FORWARD, chestRoll)),
    );
    return {
      run,
      moving,
      bend,
      flex,
      sway: clamp(-tip * 8, -1, 1),
      nod: Math.sin(this.feet.cycle * 4 * Math.PI + 1) * 0.016 * moving,
      trunk,
    };
  }

  /** Bends the legs, once everything that they hang from is in its place. */
  bendLegs(seconds: number, going: Going, how: ReturnType<Legged['go']>) {
    this.#limbs.go({ seconds, going, trunk: how.trunk, run: how.run, moving: how.moving });
  }

  /** The trunk never rises beyond what the legs on the ground can reach. */
  #sink(seconds: number, going: Going, height: number, pitch: number): number {
    const { forward, aside } = going;
    const { legLength } = this.#body;
    let most = 0;
    for (const { leg, isInAir, progress, spot } of this.feet.feet) {
      const soon = isInAir ? smooth(0.5, 1, progress) : 1;
      const hip = this.#rig.joint(leg.bone);
      const x = going.x + hip.x * aside.x + hip.z * forward.x;
      const z = going.z + hip.x * aside.z + hip.z * forward.z;
      const long = [0, 1, 2].reduce(
        (sum, i) => sum + this.#rig.between(leg.bone + i, leg.bone + i + 1).length(),
        0,
      );
      const reach = long * 0.965;
      const away = Math.min(reach * 0.95, Math.hypot(spot.x - x, spot.z - z));
      const hipHeight = height + hip.y - hip.z * Math.sin(pitch) - spot.y - PAW_HEIGHT;
      most = Math.max(most, soon * (hipHeight - Math.sqrt(reach * reach - away * away)));
    }
    this.#tooHigh = Math.max(Math.min(most, 0.3 * legLength), damp(this.#tooHigh, 0, 7, seconds));
    return this.#drop.go(this.#tooHigh, seconds);
  }
}
