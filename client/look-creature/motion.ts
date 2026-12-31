import type { Place } from '@terrain/shared/movement/walk.ts';
import { Quaternion, Vector3 } from 'three/webgpu';
import { Going } from '../creature/going.ts';
import {
  clamp,
  damp,
  FORWARD,
  mix,
  one,
  RIGHTWARD,
  Spring,
  share,
  smooth,
  soft,
  turnAbout,
  UP,
  vector,
} from '../creature/numbers.ts';
import { BONE, type Body, JAW_OPEN } from './body.ts';
import { Legged } from './legged.ts';
import { type Bone, Rig } from './rig.ts';
import { Slither } from './slither.ts';

/** The creature is drawn this many times the size it was made. */
const SIZE = 1.4;
/** Springs fly apart in longer steps than this. */
const LONGEST_STEP_SECONDS = 1 / 120;
/** Nothing walks this fast. The server has put the creature somewhere else, or time has passed without a frame. */
const FASTEST_METRES_PER_SECOND = 25;
/** How far its tail bends at once, and how far it hangs behind, from its root to its tip. */
const TAIL_EAGER = { root: 19, tip: 10 };

type How = ReturnType<Legged['go'] | Slither['go']>;

/** Everything about the face and the skin that moves without bones. */
export interface Signs {
  seconds: number;
  /** How far the skin of the chest is out, in metres. */
  breath: number;
  /** 1 when the heart beats, 0 between beats, and how long ago the last beat began. */
  beat: number;
  sinceBeat: number;
  /** How far the belly hangs behind the bones. */
  jiggle: number;
  heart: Vector3;
  /** 1 with the eyes shut. */
  shut: number;
  run: number;
  eyes: { up: number; aside: number };
  ears: [number, number];
  nod: number;
}

/** Moves the whole body of a creature that goes where the server says. */
export class Motion {
  readonly size = SIZE;
  readonly signs: Signs = {
    seconds: 0,
    breath: 0,
    beat: 0,
    sinceBeat: 0,
    jiggle: 0,
    heart: new Vector3(),
    shut: 0,
    run: 0,
    eyes: { up: 0, aside: 0 },
    ears: [0, 0],
    nod: 0,
  };
  readonly #body: Body;
  readonly #random: () => number;
  readonly #groundAt: (x: number, z: number) => number;
  #life: Life | undefined;
  #place: Place = { x: 0, z: 0, heading: 0 };

  constructor(
    body: Body,
    groundAt: (x: number, z: number) => { height: number },
    random: () => number = Math.random,
  ) {
    this.#body = body;
    this.#random = random;
    // It moves in a world that is as much smaller as it is drawn larger.
    this.#groundAt = (x, z) => groundAt(x * SIZE, z * SIZE).height / SIZE;
  }

  /** Lets time pass, in which the server moved the creature here. */
  follow(seconds: number, place: Place) {
    const to = { x: place.x / SIZE, z: place.z / SIZE, heading: place.heading };
    const from = this.#place;
    this.#place = to;
    const metres = Math.hypot(to.x - from.x, to.z - from.z) * SIZE;
    if (!this.#life || metres > FASTEST_METRES_PER_SECOND * seconds) {
      this.#life = new Life(this.#body, this.#groundAt, to, this.#random, this.signs);
      this.#life.go(LONGEST_STEP_SECONDS, to);
      return;
    }
    const steps = Math.ceil(seconds / LONGEST_STEP_SECONDS - 1e-6);
    for (let i = 1; i <= steps; i++) {
      this.#life.go(seconds / steps, {
        x: mix(from.x, to.x, i / steps),
        z: mix(from.z, to.z, i / steps),
        heading: to.heading,
      });
    }
  }

  /** The bones in the world, in metres. */
  get bones(): Bone[] {
    return (this.#life?.rig.bones ?? []).map(({ spot, turn }) => ({
      spot: spot.clone().multiplyScalar(SIZE),
      turn,
    }));
  }

  /** The bones in the smaller world that it moves in, for a drawing that is made larger as a whole. */
  get ownBones(): readonly Bone[] {
    return this.#life?.rig.bones ?? [];
  }

  /** Where it touches the ground, or is about to: its feet, or all of a body without any. */
  touching(): { x: number; y: number; z: number; isDown: boolean }[] {
    return (this.#life?.touching() ?? []).map(({ x, y, z, isDown }) => ({
      x: x * SIZE,
      y: y * SIZE,
      z: z * SIZE,
      isDown,
    }));
  }
}

/** The creature from when it was put somewhere until it is put somewhere else. */
class Life {
  readonly rig: Rig;
  readonly #body: Body;
  readonly #going: Going;
  readonly #gait: Legged | Slither;
  readonly #groundAt: (x: number, z: number) => number;
  readonly #random: () => number;
  readonly #signs: Signs;
  #seconds = 0;
  #effort = 0;
  #beats = 0;
  #breaths = 0;
  readonly #tail: { way: Vector3; speed: Vector3 }[];
  readonly #neck = new Spring(11, 0.42);
  readonly #belly = new Spring(16, 0.4);
  readonly #ears = [new Spring(9.5, 0.47), new Spring(9.5, 0.47)];
  readonly #look = { aside: new Spring(8, 1), up: new Spring(8, 1) };
  #glance = { aside: 0, up: 0, left: 0 };
  #blink = { left: 2, shut: 0 };
  #chest: { height: number; speed: number } | undefined;

  constructor(
    body: Body,
    groundAt: (x: number, z: number) => number,
    place: Place,
    random: () => number,
    signs: Signs,
  ) {
    this.#body = body;
    this.#groundAt = groundAt;
    this.#random = random;
    this.#signs = signs;
    this.rig = new Rig(body);
    this.#going = new Going(place);
    this.#gait =
      body.legs.length > 0
        ? new Legged(body, this.rig, groundAt, this.#going)
        : new Slither(body, this.rig, groundAt, this.#going);
    this.#tail = Array.from({ length: body.tailBones }, () => ({
      way: this.#going.forward.negate(),
      speed: new Vector3(),
    }));
  }

  /** One short step: where it is, its feet, its trunk, and then all that only follows. */
  go(seconds: number, place: Place) {
    this.#seconds += seconds;
    this.#going.go(seconds, place);
    const air = this.#breathe(seconds);
    const gait = this.#gait;
    const how =
      gait instanceof Legged
        ? gait.go(seconds, this.#going, this.#seconds, air)
        : gait.go(seconds, this.#going, air);
    const jolt = this.#jolt(seconds);
    this.#head(seconds, how, jolt, air);
    if (gait instanceof Legged) {
      this.#swingTail(seconds, how);
      gait.bendLegs(seconds, this.#going, how);
    }
    this.#face(seconds, how);
  }

  touching() {
    if (this.#gait instanceof Slither) return this.#gait.touching();
    return this.#gait.feet.feet.map(({ spot: { x, y, z }, isInAir }) => {
      return { x, y, z, isDown: !isInAir };
    });
  }

  /** Returns how full its chest is, from 0 to 1. */
  #breathe(seconds: number): number {
    const { speed } = this.#going;
    const { legLength, chestRadius } = this.#body;
    const pace = speed / Math.sqrt(9.81 * legLength);
    const works = mix(0.12 * smooth(0, 0.3, pace), 0.6, smooth(0.9, 1.6, pace));
    this.#effort = damp(this.#effort, works, 0.9, seconds);
    this.#breaths += seconds * mix(0.32, 2.3, this.#effort ** 1.2);
    const air = 0.5 - 0.5 * Math.cos(this.#breaths * 2 * Math.PI);
    const deep = mix(0.011, 0.03, this.#effort) * mix(0.8, 1.35, chestRadius / 0.4);

    const perSecond = mix(90, 186, this.#effort) / 60;
    this.#beats += perSecond * seconds;
    const part = share(this.#beats);
    const thump = (at: number, long: number) => Math.exp(-(((part - at) / long) ** 2));
    Object.assign(this.#signs, {
      seconds: this.#seconds,
      breath: (air - 0.35) * deep,
      beat: thump(0.1, 0.055) + 0.55 * thump(0.34, 0.06),
      sinceBeat: part / perSecond,
    });
    return air;
  }

  /** How hard the chest is thrown up or down. What is soft or heavy comes after it. */
  #jolt(seconds: number): number {
    const { y } = this.rig.bone(BONE.chest).spot;
    const before = this.#chest ?? { height: y, speed: 0 };
    const speed = (y - before.height) / seconds;
    this.#chest = { height: y, speed };
    const jolt = clamp((speed - before.speed) / seconds, -30, 30);
    const jiggle = this.#belly.go(0, seconds, -jolt * 0.43);
    this.#signs.jiggle = clamp(jiggle, -0.05, 0.05);
    return jolt;
  }

  /** The head looks around and keeps itself steady. It is heavy: it drops as the chest rises, then catches up. */
  #head(seconds: number, how: How, jolt: number, air: number) {
    const { run, moving, bend, flex, nod } = how;
    const hasLegs = this.#body.legs.length > 0;
    const lag = soft(this.#neck.go(0, seconds, hasLegs ? jolt * 1.1 : 0), 0.16);
    this.#glance.left -= seconds;
    if (this.#glance.left < 0) {
      const wide = moving > 0.3 ? 0.35 : 1;
      this.#glance = {
        left: 1.2 + this.#random() * 3,
        aside: (this.#random() * 2 - 1) * 0.75 * wide,
        up: (this.#random() - 0.6) * 0.3 * wide,
      };
    }
    const toAside = this.#glance.aside + bend * 0.9;
    const toUp = this.#glance.up * (hasLegs ? 1 : 0.6);
    const aside = this.#look.aside.go(toAside, seconds);
    const up = this.#look.up.go(toUp, seconds);
    this.#signs.eyes = {
      up: clamp((this.#glance.up - up) * 0.8, -0.2, 0.2) + 0.02,
      aside: clamp((toAside - aside) * 0.6, -0.3, 0.3),
    };

    const droop = run * 0.24 * (hasLegs ? 1 : 0.4) + (air - 0.5) * 0.05 * this.#effort + lag;
    const { rig } = this;
    // Without legs, the neck lies on the way already.
    if (hasLegs) {
      const neck = turnAbout(RIGHTWARD, droop * 0.75 - flex * 0.6);
      rig.hang(BONE.neck, turnAbout(UP, aside * 0.22).multiply(neck));
    } else
      rig.hang(BONE.neck, turnAbout(UP, aside * 0.22).multiply(turnAbout(RIGHTWARD, droop * 0.75)));
    const throat = turnAbout(RIGHTWARD, droop * 0.6 - nod + up * 0.3);
    rig.hang(BONE.throat, turnAbout(UP, aside * 0.3).multiply(throat));
    rig.hang(BONE.head, new Quaternion());
    const level = turnAbout(UP, this.#going.yaw + aside)
      .multiply(turnAbout(RIGHTWARD, up + 0.05 + lag * 0.5))
      .multiply(turnAbout(FORWARD, Math.sin(this.#seconds * 0.43) * 0.05 * (1 - moving)));
    rig.bone(BONE.head).turn.slerp(level, 0.85);
    const pants = smooth(0.35, 0.85, this.#effort);
    const jaw = JAW_OPEN * (0.03 + pants * (0.62 + 0.3 * air));
    rig.hang(BONE.jaw, turnAbout(RIGHTWARD, jaw - JAW_OPEN));
  }

  /** Links on springs, slower toward the tip, so that moves travel down the tail and go on after a stop. */
  #swingTail(seconds: number, { trunk, moving, run, sway }: How) {
    const { rig } = this;
    const last = this.#body.tailBones - 1;
    const back = trunk.clone().invert();
    this.#tail.forEach(({ way, speed }, i) => {
      const bone = BONE.tail + i;
      const before = i === 0 ? BONE.hips : bone - 1;
      const spot = rig.hung(bone, before);
      const made = i < last ? rig.between(bone, bone + 1) : new Vector3(0, 0.12, -1);
      made.normalize();
      const swings =
        Math.sin(this.#seconds * mix(1.5, 4, moving) - i * 0.75) * mix(0.1, 0.07, moving) +
        sway * 0.05;
      const wanted = made
        .clone()
        .applyQuaternion(turnAbout(UP, swings).multiply(turnAbout(RIGHTWARD, -0.08 * run)))
        .applyQuaternion(rig.bone(before).turn);
      // It keeps off the ground.
      const low = this.#groundAt(spot.x, spot.z) + 0.12 - spot.y;
      if (low > -0.1) wanted.setY(Math.max(wanted.y, low * 1.5)).normalize();
      const eager = mix(TAIL_EAGER.root, TAIL_EAGER.tip, i / last);
      speed
        .addScaledVector(wanted.sub(way), eager * eager * seconds)
        .multiplyScalar(Math.exp(-eager * seconds));
      way.addScaledVector(speed, seconds).normalize();
      const turn = new Quaternion().setFromUnitVectors(made, way.clone().applyQuaternion(back));
      rig.put(bone, spot, trunk.clone().multiply(turn));
    });
  }

  #face(seconds: number, { run, moving, nod }: How) {
    const blink = this.#blink;
    blink.left -= seconds;
    if (blink.left < 0) {
      blink.left = this.#random() < 0.2 ? 0.28 : 2 + this.#random() * 3.5;
      blink.shut = 1;
    }
    blink.shut = Math.max(0, blink.shut - seconds * 5.5);
    const ear = (i: number) => {
      const twitch = Math.exp(-((this.#seconds * 0.6 + i * 1.7) % 4.1) * 6) * 0.35;
      const back = -run * 0.75 - moving * 0.12 + twitch;
      return clamp(one(this.#ears, i).go(back, seconds), -1.1, 0.5);
    };
    const chest = this.rig.bone(BONE.chest);
    const heart = vector(this.#body.heart.at)
      .sub(this.rig.joint(BONE.chest))
      .applyQuaternion(chest.turn)
      .add(chest.spot);
    Object.assign(this.#signs, {
      shut: Math.sin(Math.PI * blink.shut),
      run,
      ears: [ear(0), ear(1)],
      nod,
      heart,
    });
  }
}
