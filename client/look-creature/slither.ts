import { Quaternion, Vector3 } from 'three/webgpu';
import { type Body, BONE } from './body.ts';
import type { Going } from '../creature/going.ts';
import { clamp, damp, mix, one, smooth, turnAbout, UP, wrap } from '../creature/numbers.ts';
import type { Rig } from './rig.ts';

/** How far the front winds to each side, and how many radians of its wave fit in a metre. */
const WIDE = { slow: 0.15, fast: 0.13 };
const TIGHT = { slow: 5.2, fast: 3.4 };
/** How long a way the body keeps, which is more than its length. */
const KEPT_METRES = 8;
/** What is always left of it when the body goes back, which is still more than its length. */
const LEAST_METRES = 5;
const LEAST_STEP = 0.015;
/** The winding front goes further than the creature does, but never faster than this many times its speed. */
const FRONT_SPEED = 2;
/** How far one joint bends to the side at most, in radians. */
const MOST_BEND = 1.1;
/** How fast a stretch of it swings round on the ground at most, in radians a second. A fast slither needs about 8. */
const SWING_SPEED = 12;

interface Point {
  x: number;
  z: number;
  /** How far along the way it is. */
  along: number;
}

/** A body without legs: its front lays a winding way on the ground, and all of the body passes along that same way. */
export class Slither {
  readonly #body: Body;
  readonly #rig: Rig;
  readonly #groundAt: (x: number, z: number) => number;
  /** From the neck to the end of the tail. */
  readonly #chain: number[];
  readonly #size: number;
  #way: Point[] = [];
  /** Where the creature was a moment ago. */
  #at: { x: number; z: number };
  #wide = 0.1;
  #wave = 0;
  #raised = 1;
  #run = 0;
  #bend = 0;
  readonly #over: number[];
  /** How far each stretch is bent to the side, and which way it lies on the ground. */
  readonly #swung: { bend: number; facing: number }[] = [];

  constructor(
    body: Body,
    rig: Rig,
    groundAt: (x: number, z: number) => number,
    { x, z, forward, aside }: Going,
  ) {
    this.#body = body;
    this.#rig = rig;
    this.#groundAt = groundAt;
    this.#at = { x, z };
    const tail = Array.from({ length: body.tailBones }, (_, i) => BONE.tail + i);
    this.#chain = [BONE.neck, BONE.chest, BONE.back, BONE.loins, BONE.hips, ...tail];
    this.#over = this.#chain.map(() => 0);
    this.#size = 0.7 + (0.3 * body.length) / 2.4;
    for (let back = KEPT_METRES; back >= 0; back -= 0.02) {
      const wide = -0.13 * Math.sin(back * TIGHT.slow) * Math.min(1, back);
      const at = (from: number, axis: 'x' | 'z') =>
        from - forward[axis] * back + aside[axis] * wide;
      this.#lay(at(x, 'x'), at(z, 'z'));
    }
  }

  go(seconds: number, going: Going, breath: number) {
    const { speed, yawRate, aside, yaw } = going;
    const { legLength, bellyRadius } = this.#body;
    const pace = speed / Math.sqrt(9.81 * legLength);
    this.#run = damp(this.#run, smooth(0.62, 1.15, pace), 5, seconds);
    const moving = smooth(0.02, 0.25, pace);
    this.#bend = damp(this.#bend, clamp(yawRate * 0.16, -0.42, 0.42), 5, seconds);

    const passed = speed * seconds;
    const tight =
      mix(TIGHT.slow, TIGHT.fast, this.#run) / (0.55 + (0.45 * this.#body.length) / 2.4);
    // It never coils tighter than its own thickness allows, and winds less in a turn.
    const widest = 0.42 / (bellyRadius * tight * tight);
    const wide =
      Math.min(mix(WIDE.slow, WIDE.fast, this.#run) * this.#size, widest) *
      (1 - 0.75 * smooth(1, 5, Math.abs(yawRate)));
    // After a stop it comes back a little. Then all of it goes back along the way it came, for as far as it moved.
    const { x, z, forward } = going;
    const onward = (x - this.#at.x) * forward.x + (z - this.#at.z) * forward.z;
    this.#at = { x, z };
    this.#wave += (onward < 0 ? -passed : passed) * tight;
    this.#wide = damp(this.#wide, wide, 3, passed);
    const winds = this.#wide * Math.sin(this.#wave);
    if (onward < 0) this.#backUp(-onward);
    else this.#goToward(x + aside.x * winds, z + aside.z * winds, passed * FRONT_SPEED);

    this.#raised = damp(this.#raised, mix(1, 0.45, moving), 3, seconds);
    const spots = this.#spots(seconds, breath, yaw);
    this.#turnBones(spots, going);
    return {
      run: this.#run,
      moving,
      bend: this.#bend,
      flex: 0,
      sway: 0,
      nod: 0,
      trunk: turnAbout(UP, yaw),
    };
  }

  /** Takes this much away from the end of the way, but always leaves enough to lie on. */
  #backUp(metres: number) {
    const end = one(this.#way, this.#way.length - 1);
    const along = Math.max(end.along - metres, one(this.#way, 0).along + LEAST_METRES);
    if (along >= end.along) return;
    while (one(this.#way, this.#way.length - 2).along > along) this.#way.pop();
    const [a, b] = [one(this.#way, this.#way.length - 2), one(this.#way, this.#way.length - 1)];
    const part = (along - a.along) / (b.along - a.along || 1);
    this.#way[this.#way.length - 1] = { x: mix(a.x, b.x, part), z: mix(a.z, b.z, part), along };
  }

  /** Lays the way on toward this place, but no further than this, so that the front never jumps to it. */
  #goToward(x: number, z: number, most: number) {
    const end = one(this.#way, this.#way.length - 1);
    const metres = Math.hypot(x - end.x, z - end.z);
    if (metres === 0) return;
    const part = Math.min(1, most / metres);
    this.#lay(mix(end.x, x, part), mix(end.z, z, part));
  }

  #lay(x: number, z: number) {
    const [before, last] = this.#way.slice(-2);
    if (before && last && Math.hypot(last.x - before.x, last.z - before.z) < LEAST_STEP)
      this.#way.pop();
    const end = this.#way.at(-1);
    const along = end ? end.along + Math.hypot(x - end.x, z - end.z) : 0;
    this.#way.push({ x, z, along });
    const kept = this.#way.findIndex((point) => along - point.along < KEPT_METRES);
    if (kept > 200) this.#way.splice(0, kept);
  }

  /** Where each joint lies, this far back along the way. */
  #spots(seconds: number, breath: number, yaw: number): Vector3[] {
    const chain = this.#chain;
    const { bellyRadius } = this.#body;
    const links = chain.map((bone, i) =>
      i === 0 ? 0 : this.#rig.between(one(chain, i - 1), bone).length(),
    );
    let k = this.#way.length - 1;
    let along = one(this.#way, k).along;
    const spots = links.map((link) => {
      along -= link;
      while (k > 1 && one(this.#way, k - 1).along > along) k--;
      const [a, b] = [one(this.#way, k - 1), one(this.#way, k)];
      const part = clamp((along - a.along) / Math.max(1e-6, b.along - a.along), 0, 1);
      return new Vector3(mix(a.x, b.x, part), 0, mix(a.z, b.z, part));
    });
    const flat = spots.map(({ x, z }) => ({ x, z }));
    let facing = yaw;
    spots.forEach((spot, i) => {
      // It climbs over its own coils.
      const near = Math.min(
        9,
        ...flat.slice(i + 4).map(({ x, z }) => Math.hypot(one(flat, i).x - x, one(flat, i).z - z)),
      );
      const over = 2.15 * bellyRadius * smooth(3.4 * bellyRadius, 1.7 * bellyRadius, near);
      this.#over[i] = damp(one(this.#over, i), over, 10, seconds);
      const raised = ([0.2, 0.1, 0.025][i] ?? 0) * this.#raised * this.#size;
      const lies = this.#rig.joint(one(chain, i)).y * 0.93;
      spot.y =
        this.#groundAt(spot.x, spot.z) +
        lies +
        raised +
        one(this.#over, i) +
        (i < 4 ? breath * 0.004 : 0);
      if (i === 0) return;
      // Links keep their length over bumps and round bends, and never fold back on each other.
      const before = one(spots, i - 1);
      const way = spot.clone().sub(before);
      const wanted = Math.atan2(-way.x, -way.z);
      const last = this.#swung[i];
      const was = last ? last.bend : wrap(wanted - facing);
      // Folded double, left and right are the same to it, so it stays on the side where it is.
      const bend = clamp(was + wrap(wanted - facing - was), -MOST_BEND, MOST_BEND);
      const swing = last ? wrap(facing + bend - last.facing) : 0;
      const most = SWING_SPEED * seconds;
      facing = last ? last.facing + clamp(swing, -most, most) : facing + bend;
      this.#swung[i] = { bend, facing };
      way.applyAxisAngle(UP, facing - wanted);
      spot.copy(before).addScaledVector(way, one(links, i) / (way.length() || 1));
    });
    return spots;
  }

  /** Each bone turns with the stretch of body that its skin covers: ahead of it in the trunk, behind it in the tail. */
  #turnBones(spots: Vector3[], { forward }: Going) {
    const chain = this.#chain;
    const last = chain.length - 1;
    chain.forEach((bone, i) => {
      const isTail = bone >= BONE.tail;
      const ahead = i === 0 ? 0 : isTail && i < last ? i : i - 1;
      const behind = i === 0 ? 1 : (isTail && i < last) || bone === BONE.hips ? i + 1 : i;
      const toward = one(spots, ahead).clone().sub(one(spots, behind)).normalize();
      if (i === 0) toward.lerp(forward.setY(0.25), 0.6).normalize();
      const made =
        i === 0
          ? this.#rig.between(BONE.neck, BONE.throat)
          : this.#rig.between(one(chain, behind), one(chain, ahead));
      const facing = turnAbout(UP, Math.atan2(toward.x, toward.z));
      const tilt = new Quaternion().setFromUnitVectors(
        made.normalize(),
        toward.applyQuaternion(facing.clone().invert()),
      );
      this.#rig.put(bone, one(spots, i), facing.multiply(tilt));
    });
  }

  /** Where the body lies on the ground. */
  touching() {
    return this.#chain.slice(3).map((bone) => {
      const { x, y, z } = this.#rig.bone(bone).spot;
      return { x, y, z, isDown: true };
    });
  }
}
