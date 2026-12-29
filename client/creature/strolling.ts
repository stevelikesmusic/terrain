import type { Place } from '@terrain/shared/movement/walk.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { Back, type Foot, USUAL_LOAD } from './back.ts';
import { Going } from './going.ts';
import { Head } from './head.ts';
import { damp, mix, smooth, soft, wrap } from './numbers.ts';
import { dot, minus, size, unit } from './point.ts';
import { at, carried, type Pose, pieceAt, posed, type Rest, restOf, type Turn } from './posing.ts';
import { Slither } from './slither.ts';
import type { StandingBody, StandingLeg } from './standing.ts';
import { Tail } from './tail.ts';

export type GroundAt = (x: number, z: number) => { height: number };

/** Whoever is further away than this after one frame was put there, and did not walk. */
const FAR_METRES = 2;
/** Springs fly apart in longer steps than this. */
const LONGEST_TICK = 1 / 120;
/** Slower than this, steps get smaller and smaller until it stands, in metres a second. */
const SMALL_STEPS_BELOW = 0.8;
/** At this speed, for each root of a metre of leg, it takes its longest steps. */
const FULL_STRIDE = 7;
/** The furthest a foot goes over the ground in one step, as a share of the leg's length. */
const LONGEST_STEP = 0.76;
const SHORTEST_STEP = 0.4;
/** Share of the time that a foot is on the ground, walking slowly and at full stride. */
const ON_GROUND = { slow: 0.62, fast: 0.32 };
/** How often each leg steps at most, in a second, walking slowly and at full stride. A faster creature leaps instead. */
const MOST_STEPS = { slow: 1.8, fast: 3.9 };
/** How high a foot is lifted, as a share of the leg's length. */
const LIFT = 0.22;
/** A leg is never quite straight. */
const STRAIGHT = 0.995;
/** The chest of a resting and of a running creature gets this much wider with each breath, as a share. */
const BREATHS = { resting: 0.045, running: 0.075 };
const BREATHS_PER_SECOND = { resting: 0.32, running: 2 };
/** Without any of the extra sway, some of the winding and of the looking around stays. */
const CALM = { slither: 0.4, head: 0.5 };

const amounts = tuningFile.liveliness;

export interface StrollOptions {
  /** For players who asked their device for less motion. */
  calm?: boolean;
  /** From 0 to 1. Decides where it looks. */
  random?: () => number;
}

interface Leg {
  hip: Point;
  ankle: Point;
  thigh: number;
  shin: number;
  /** Which way its knee points. */
  bend: Point;
  /** Its pieces as it stands. */
  pieces: { thigh: Volume; shin: Volume; foot: Volume };
  /** Where in the rhythm its step begins, from 0 to 1. */
  begins: number;
  /** The piece of the trunk that it hangs from. */
  piece: number;
  /** Which pair of legs that walk it belongs to, from the rear, or -1. */
  pair: number;
  side: StandingLeg['side'];
}

/** What all legs share in one moment. */
interface Step {
  /** Metres a foot goes back while it is on the ground, and the share of the time that it is. */
  far: number;
  onGround: number;
  /** From 0, standing, to 1 for whole steps. */
  effort: number;
}
const STANDS: Step = { far: 0, onGround: 1, effort: 0 };

/** Everything that swings, from when a creature is put somewhere until it is put somewhere else. */
interface Life {
  going: Going;
  back: Back | undefined;
  tail: Tail;
  head: Head;
  slither: Slither | undefined;
  seconds: number;
  breaths: number;
  effort: number;
  step: Step;
  /** How high its front was thrown a moment ago, and how fast. */
  thrown: { height: number; speed: number };
}

/**
 * Moves the whole body of a creature that goes where the server says. Legs step in turn, with feet that stay where they
 * are put, and the back carries its weight on them. The tail and the head follow. Without legs to stand on, a body
 * slithers. It looks the same however long the frames take.
 *
 * It gives the pieces of the body in the creature's own space: looking along +z, with the ground under it at 0.
 */
export class Stroll {
  /** Where that space is in the world, and how it is turned: ahead, and to lie along the slope. */
  readonly at = new Vector3();
  readonly turn = new Quaternion();
  volumes: Volume[] = [];
  readonly #calm: boolean;
  readonly #random: () => number;
  #rest!: Rest;
  #legs: Leg[] = [];
  /** Metres from the middle to where the slope is felt. */
  #half = { long: 1, wide: 0.2 };
  /** Of the shortest leg that walks, or 0. */
  #legLength = 0;
  #last: Place | undefined;
  #life: Life | undefined;
  /** How many steps each leg has taken. */
  #rhythm = 0;

  constructor(body: StandingBody, { calm = false, random = Math.random }: StrollOptions = {}) {
    this.#calm = calm;
    this.#random = random;
    this.take(body);
  }

  /** Goes on from here with another body, or in another pose. */
  take({ volumes, legs, carriedBy, weightAt }: StandingBody) {
    // The server's place for a creature is where its weight is.
    const middle = { x: 0, y: 0, z: -weightAt.z };
    const moved = volumes.map((one) => shifted(one, middle));
    this.#rest = restOf(moved.filter(({ limb }) => limb === undefined));
    const pairs = [...new Set(legs.map(({ id }) => id))];
    const hipOf = (id: number) => legs.find((leg) => leg.id === id)?.hip.z ?? 0;
    const walking = pairs
      .filter((id) => carriedBy === 'legs' && legs.some((leg) => leg.id === id && leg.onGround))
      .sort((a, b) => hipOf(a) - hipOf(b));
    this.#legs = legs.map((leg) => {
      const pieces = moved.filter(({ limb }) => limb === `${leg.id} ${leg.side}`);
      const isOdd = (pairs.indexOf(leg.id) + (leg.side === 'left' ? 0 : 1)) % 2 === 1;
      const joints = jointsOf(leg, middle);
      return {
        ...joints,
        pieces: Object.fromEntries(pieces.map((one) => [one.of, one])) as unknown as Leg['pieces'],
        // Each leg takes turns with the one across from it and with its neighbors.
        begins: isOdd ? 0.5 : 0,
        piece: pieceAt(joints.hip, this.#rest),
        pair: walking.indexOf(leg.id),
        side: leg.side,
      };
    });
    const ends = this.#rest.trunk.map(({ z }) => Math.abs(z));
    this.#half = {
      long: Math.max(0.1, ...ends),
      wide: Math.max(0.1, ...this.#legs.map(({ ankle }) => Math.abs(ankle.x))),
    };
    const lengths = this.#legs
      .filter(({ pair }) => pair >= 0)
      .map(({ thigh, shin }) => thigh + shin);
    this.#legLength = lengths.length > 0 ? Math.min(...lengths) : 0;
    this.#life = undefined;
  }

  /** Lets time pass, in which it came here. */
  go(seconds: number, place: Place, groundAt: GroundAt) {
    const last = this.#last;
    this.#last = place;
    const isPutThere = !last || Math.hypot(place.x - last.x, place.z - last.z) > FAR_METRES;
    if (!this.#life || isPutThere) this.#life = this.#begin(place);
    else {
      const ticks = Math.ceil(seconds / LONGEST_TICK - 1e-6);
      for (let i = 1; i <= ticks; i++) {
        const share = i / ticks;
        this.#tick(this.#life, seconds / ticks, {
          x: last.x + (place.x - last.x) * share,
          z: last.z + (place.z - last.z) * share,
          heading: place.heading,
        });
      }
    }
    this.#draw(this.#life, groundAt);
  }

  #begin(place: Place): Life {
    const rest = this.#rest;
    const going = new Going(place);
    const lively = this.#calm ? 0 : 1;
    const hips = this.#legs
      .filter(({ pair, side }) => pair >= 0 && side === 'left')
      .sort((a, b) => a.pair - b.pair)
      .map(({ hip }) => hip.z);
    const winds = amounts.slither.value * (this.#calm ? CALM.slither : 1);
    const isCarried = hips.length > 0;
    return {
      going,
      back: isCarried
        ? new Back(rest, this.#legLength, hips, lively * amounts.back.value)
        : undefined,
      slither: isCarried
        ? undefined
        : new Slither(
            rest,
            going,
            winds,
            this.#legs.map(({ piece }) => piece),
          ),
      tail: new Tail(rest, going.yaw, lively * amounts.tail.value),
      head: new Head(rest, this.#random, amounts.head.value * (this.#calm ? CALM.head : 1)),
      seconds: 0,
      breaths: 0,
      effort: 0,
      step: STANDS,
      thrown: { height: 0, speed: 0 },
    };
  }

  /** One short moment: where it is, its feet, its back, and then all that only follows. */
  #tick(life: Life, seconds: number, place: Place) {
    const { going, back, slither, head, tail } = life;
    going.go(seconds, place);
    life.seconds += seconds;
    const natural = Math.sqrt(9.81 * (this.#legLength || 0.4));
    const pace = going.speed / natural;
    const moving = smooth(0.02, 0.25, pace);
    const run = smooth(0.7, 3, pace);
    life.effort = damp(life.effort, 0.25 * moving + 0.75 * run, 0.9, seconds);
    const { resting, running } = BREATHS_PER_SECOND;
    life.breaths += mix(resting, running, life.effort) * seconds;

    let jolt = 0;
    if (back) {
      life.step = this.#step(seconds, going.speed);
      const feet = this.#feet(life.step);
      const usual = mix(1, life.step.onGround, life.step.effort) * USUAL_LOAD;
      back.go(seconds, going, { moving, run, time: life.seconds }, feet, usual);
      const height = back.rises.front;
      const speed = (height - life.thrown.height) / seconds;
      jolt = (speed - life.thrown.speed) / seconds;
      life.thrown = { height, speed };
      tail.go(seconds, this.#tailRoot(life, back.pose(head.neck).turns), moving);
    }
    slither?.go(seconds, going);
    head.go(seconds, going, moving, jolt);
  }

  /** How the end of its back is turned in the world, which its tail follows. */
  #tailRoot({ going, back }: Life, turns: Turn[]): Turn {
    const { yaw, pitch } = at(turns, 0);
    const thrown = back ? back.rises.rear / this.#legLength : 0;
    return { yaw: going.yaw + yaw, pitch: pitch + 2 * thrown };
  }

  /** The rhythm of all legs together at this speed. */
  #step(seconds: number, speed: number): Step {
    const length = this.#legLength;
    const stride = Math.min(1, speed / (FULL_STRIDE * Math.sqrt(length)));
    const effort = Math.min(1, speed / SMALL_STEPS_BELOW);
    const longest = LONGEST_STEP * (SHORTEST_STEP + (1 - SHORTEST_STEP) * stride);
    const far = length * longest * effort;
    let onGround = ON_GROUND.slow + (ON_GROUND.fast - ON_GROUND.slow) * stride;
    // A foot stays in its place when it goes back exactly as fast as the body goes on.
    let perSecond = far > 0 ? (onGround * speed) / far : 0;
    const most = mix(MOST_STEPS.slow, MOST_STEPS.fast, stride);
    if (perSecond > most) {
      onGround *= most / perSecond;
      perSecond = most;
    }
    this.#rhythm += perSecond * seconds;
    return { far, onGround, effort };
  }

  /** What each pair of feet does now, on the left and on the right, from the rear. */
  #feet({ far, onGround, effort }: Step): [Foot, Foot][] {
    const feet: [Foot, Foot][] = [];
    for (const { pair, side, begins } of this.#legs) {
      if (pair < 0) continue;
      const now = (this.#rhythm + begins) % 1;
      const pressed = now < onGround ? Math.sin((Math.PI * now) / onGround) : 0;
      const foot = {
        load: mix(USUAL_LOAD, pressed, effort),
        ahead: this.#ahead(now, far, onGround) / this.#legLength,
      };
      feet[pair] ??= [foot, foot];
      at(feet, pair)[side === 'left' ? 0 : 1] = foot;
    }
    return feet;
  }

  /** From half a step ahead to half a step behind, and back through the air. */
  #ahead(now: number, far: number, onGround: number) {
    const inAir = Math.max(0, (now - onGround) / (1 - onGround));
    return far * (now < onGround ? 0.5 - now / onGround : smooth(0, 1, inAir) - 0.5);
  }

  #draw(life: Life, groundAt: GroundAt) {
    const { going, back, slither, head, tail } = life;
    const under = this.#lieAlong(going, groundAt);
    const rest = this.#rest;
    const { neck, looks } = head;
    let pose: Pose;
    if (slither) {
      const lying = slither.pose(going);
      // It lies the way it came, and its head can only turn so far from there.
      const ahead = at(lying.turns, lying.turns.length - 1).yaw;
      const yaw = ahead + soft(wrap(looks.yaw - ahead), 0.9);
      pose = { ...lying, head: { yaw, pitch: looks.pitch } };
    } else {
      const standing = (back as Back).pose(neck);
      const root = this.#tailRoot(life, standing.turns);
      pose = {
        ...standing,
        head: looks,
        tail: tail.joints(at(standing.trunk, 0), root, going.yaw),
      };
    }
    const deep = mix(BREATHS.resting, BREATHS.running, life.effort) * amounts.breath.value;
    const breath = deep * (0.5 - 0.5 * Math.cos(life.breaths * 2 * Math.PI));
    const way = this.#way(going);
    this.volumes = posed(rest, pose, under, breath).concat(
      this.#legs.flatMap((leg) => this.#place(leg, life, pose, way, under)),
    );
  }

  /** Where the creature goes in its own space, which is not straight ahead while it turns. */
  #way({ velocity, speed, forward, aside }: Going) {
    if (speed < 1e-6) return { x: 0, z: 1 };
    return {
      x: (velocity.x * aside.x + velocity.z * aside.z) / speed,
      z: (velocity.x * forward.x + velocity.z * forward.z) / speed,
    };
  }

  /**
   * Puts its space on the ground, along the slope between its ends and between its sides. Returns how high the ground
   * is at a place in that space, since the real ground is not flat.
   */
  #lieAlong({ x, z, yaw }: Going, groundAt: GroundAt): (x: number, z: number) => number {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const height = (left: number, ahead: number) =>
      groundAt(x + cos * left + sin * ahead, z - sin * left + cos * ahead).height;
    const { long, wide } = this.#half;
    const slopeAhead = (height(0, long) - height(0, -long)) / (2 * long);
    const slopeLeft = (height(wide, 0) - height(-wide, 0)) / (2 * wide);
    const ahead = new Vector3(sin, slopeAhead, cos).normalize();
    const up = ahead
      .clone()
      .cross(new Vector3(cos, slopeLeft, -sin))
      .normalize();
    const left = up.clone().cross(ahead);
    this.at.set(x, groundAt(x, z).height, z);
    this.turn.setFromRotationMatrix(new Matrix4().makeBasis(left, up, ahead));
    return (toLeft, toFront) => {
      const spot = this.at.clone().addScaledVector(left, toLeft).addScaledVector(ahead, toFront);
      return (groundAt(spot.x, spot.z).height - spot.y) * up.y;
    };
  }

  #place(
    leg: Leg,
    { back, step: { far, onGround, effort } }: Life,
    pose: Pose,
    way: { x: number; z: number },
    under: (x: number, z: number) => number,
  ): Volume[] {
    const at = (place: Point) => carried(place, leg.piece, this.#rest, pose);
    const hip = at(leg.hip);
    hip.y += under(hip.x, hip.z);
    if (!back || leg.pair < 0) {
      const up = { x: 0, y: under(hip.x, hip.z), z: 0 };
      return Object.values(leg.pieces).map((one) => ({
        ...one,
        from: add(at(one.from), up),
        to: add(at(one.to), up),
      }));
    }
    hip.y += back.hipRise(leg.pair, leg.hip.x);
    const now = (this.#rhythm + leg.begins) % 1;
    const inAir = Math.max(0, (now - onGround) / (1 - onGround));
    const ahead = this.#ahead(now, far, onGround);
    const lift = Math.sin(inAir * Math.PI) * LIFT * (leg.thigh + leg.shin) * effort;
    const [x, z] = [leg.ankle.x + way.x * ahead, leg.ankle.z + way.z * ahead];
    const wish = { x, y: leg.ankle.y + under(x, z) + lift, z };
    const line = minus(wish, hip);
    const [least, most] = [
      Math.abs(leg.thigh - leg.shin) * 1.01,
      (leg.thigh + leg.shin) * STRAIGHT,
    ];
    const reach = clamp(size(line), least, most);
    const down = unit(line);
    const ankle = add(hip, down, reach);
    const along = (leg.thigh ** 2 - leg.shin ** 2 + reach ** 2) / (2 * reach);
    const off = Math.sqrt(Math.max(0, leg.thigh ** 2 - along ** 2));
    const bend = unit(add(leg.bend, down, -dot(leg.bend, down)));
    const knee = add(add(hip, down, along), bend, off);
    const { thigh, shin, foot } = leg.pieces;
    return [
      { ...thigh, from: hip, to: knee },
      { ...shin, from: knee, to: ankle },
      shifted(foot, minus(ankle, leg.ankle)),
    ];
  }
}

function jointsOf(leg: StandingLeg, by: Point) {
  const [hip, knee, ankle] = [leg.hip, leg.knee, leg.ankle].map((one) => add(one, by)) as [
    Point,
    Point,
    Point,
  ];
  const down = unit(minus(ankle, hip));
  const toKnee = minus(knee, hip);
  const bend = add(toKnee, down, -dot(toKnee, down));
  return {
    hip,
    ankle,
    thigh: size(toKnee),
    shin: size(minus(ankle, knee)),
    // A straight leg shows no way to bend, and then its knee goes ahead.
    bend: size(bend) > 1e-4 ? unit(bend) : { x: 0, y: 0, z: 1 },
  };
}

const shifted = (one: Volume, by: Point): Volume => ({
  ...one,
  from: add(one.from, by),
  to: add(one.to, by),
});
