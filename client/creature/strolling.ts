import type { Trunk as TreeTrunk } from '@terrain/shared/movement/around-trunks.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { Back, type Foot } from './back.ts';
import { Feet, type Lie, type WalkingLeg } from './feet.ts';
import { buildOf } from './gaits/build.ts';
import type { Gait } from './gaits/gait.ts';
import { runOf } from './gaits/gaits.ts';
import { Going } from './going.ts';
import { Head } from './head.ts';
import { type Mind, turnTo } from './mind.ts';
import { damp, mix, smooth, soft, wrap } from './numbers.ts';
import { dot, minus, size, unit } from './point.ts';
import {
  at,
  carried,
  type Pose,
  pieceAt,
  posed,
  type Rest,
  restOf,
  type Turn,
  turned,
} from './posing.ts';
import { neckOf, noseOver, reachDown } from './reach-down.ts';
import { type Bender, benderFor } from './round-trunks.ts';
import { Slither } from './slither.ts';
import { atLeastUp, type StandingBody, type StandingLeg } from './standing.ts';
import { Tail } from './tail.ts';

/**
 * What a body stands on. `afloat` is how far water carries it there, from 0 to 1: then its feet hang, and don't push the
 * ground away.
 */
export type GroundAt = (x: number, z: number) => { height: number; afloat?: number };
type Under = (x: number, z: number) => number;

/** Whoever is further away than this after one frame was put there, and did not walk. */
const FAR_METRES = 2;
/** Springs fly apart in longer steps than this. */
const LONGEST_TICK = 1 / 120;
/** A leg is never quite straight. */
const STRAIGHT = 0.995;
/** How quickly a body that sank to reach its feet comes up again, for each second. */
const COMES_UP = 6;
/** How far above the ground it stays when it sinks, in metres. */
const CLEAR = 0.02;
/**
 * A foot that has to go further out is put there as exactly as this, in metres. Its place comes and goes with every
 * breath, so any coarser it would be seen to jump.
 */
const EXACT = 0.0001;
/** How far a standing body leans to each side when its legs let it, as a share of their length. */
const LEANS_ASIDE = 0.045;
/** How exactly it is found how far they let it, in metres. */
const LEAN_STEP = 0.001;
/** How far a body crouches at most as it goes, as a share of a leg's length. */
const CROUCH = 0.08;
/** The chest of a resting and of a running creature gets this much wider with each breath, as a share. */
const BREATHS = { resting: 0.045, running: 0.075 };
/** How far the tail of someone worn out hangs, in radians. */
const TAIL_HANGS = 0.45;
const BREATHS_PER_SECOND = { resting: 0.32, running: 2 };
/** How much of a leap the neck takes away before it reaches the head. */
const STEADIES_LEAP = 0.5;
/** Without any of the extra sway, some of the winding and of the looking around stays. */
const CALM = { slither: 0.4, head: 0.5 };

const amounts = tuningFile.liveliness;

export interface StrollOptions {
  /** For players who asked their device for less motion. */
  calm?: boolean;
  /** From 0 to 1. Decides where it looks. */
  random?: () => number;
  /** The tree trunks within so many metres, for its rear and its tail to bend round. Without it, there are none. */
  trunksNear?: (x: number, z: number, metres: number) => readonly TreeTrunk[];
}

interface Leg extends WalkingLeg {
  thigh: number;
  shin: number;
  /** Which way its knee points. */
  bend: Point;
  /** Its pieces as it stands. */
  pieces: { thigh: Volume; shin: Volume; foot: Volume };
  /** The piece of the trunk that it hangs from. */
  piece: number;
  /** Which of the feet that walk is its own, or -1. Then its pair is -1 too. */
  foot: number;
}

/** Everything that swings, from when a creature is put somewhere until it is put somewhere else. */
interface Life {
  going: Going;
  /** Where it would be if it had only come as far as its feet took it. Water that carries it takes it further. */
  treads: Going;
  /** Without legs to stand on, it has a way to slither instead of these two. */
  back: Back | undefined;
  feet: Feet | undefined;
  /** Where the back holds the hips of the legs that it stands on. */
  hips: Point[];
  tail: Tail;
  head: Head;
  slither: Slither | undefined;
  /** Bends its rear and its tail round trunks. */
  round: Bender;
  seconds: number;
  breaths: number;
  effort: number;
  /** How far it sinks for its legs to reach the ground. */
  sunk: number;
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
  readonly #trunksNear: NonNullable<StrollOptions['trunksNear']>;
  #rest!: Rest;
  #legs: Leg[] = [];
  /** The legs that it stands on, in the order of their feet. */
  #walking: Leg[] = [];
  /** How it runs. */
  #run!: Gait;
  #stiff = 0;
  /** Metres from the middle to where the slope is felt. */
  #half = { long: 1, wide: 0.2 };
  /** Of the shortest leg that walks, or 0. */
  #legLength = 0;
  #last: Place | undefined;
  #life: Life | undefined;
  #mind: Mind = {};

  constructor(
    body: StandingBody,
    { calm = false, random = Math.random, trunksNear = () => [] }: StrollOptions = {},
  ) {
    this.#trunksNear = trunksNear;
    this.#calm = calm;
    this.#random = random;
    this.take(body);
  }

  /** Goes on from here with another body, or in another pose. */
  take({ volumes, legs, carriedBy, weightAt, stiff }: StandingBody) {
    // The server's place for a creature is where its weight is.
    const middle = { x: 0, y: 0, z: -weightAt.z };
    const moved = volumes.map((one) => shifted(one, middle));
    this.#rest = restOf(moved.filter(({ limb }) => limb === undefined));
    const pairs = [...new Set(legs.map(({ id }) => id))];
    const hipOf = (id: number) => legs.find((leg) => leg.id === id)?.hip.z ?? 0;
    const walking = pairs
      .filter((id) => carriedBy === 'legs' && legs.some((leg) => leg.id === id && leg.onGround))
      .sort((a, b) => hipOf(a) - hipOf(b));
    let feet = 0;
    this.#legs = legs.map((leg) => {
      const pieces = moved.filter(({ limb }) => limb === `${leg.id} ${leg.side}`);
      const isOdd = (pairs.indexOf(leg.id) + (leg.side === 'left' ? 0 : 1)) % 2 === 1;
      const joints = jointsOf(leg, middle);
      const pair = walking.indexOf(leg.id);
      return {
        ...joints,
        long: joints.thigh + joints.shin,
        sinks: (joints.thigh + joints.shin) * CROUCH,
        pieces: Object.fromEntries(pieces.map((one) => [one.of, one])) as unknown as Leg['pieces'],
        // Each leg takes turns with the one across from it and with its neighbors.
        begins: isOdd ? 0.5 : 0,
        piece: pieceAt(joints.hip, this.#rest),
        pair,
        foot: pair < 0 ? -1 : feet++,
        side: leg.side,
      };
    });
    this.#walking = this.#legs.filter(({ foot }) => foot >= 0);
    this.#stiff = stiff;
    const back = moved.filter(({ of }) => of === 'trunk');
    this.#run = runOf(buildOf(back, this.#walking, { stiff, tail: this.#rest.tailLong }));
    const ends = this.#rest.trunk.map(({ z }) => Math.abs(z));
    this.#half = {
      long: Math.max(0.1, ...ends),
      wide: Math.max(0.1, ...this.#legs.map(({ ankle }) => Math.abs(ankle.x))),
    };
    const lengths = this.#legs.filter(({ pair }) => pair >= 0).map(({ long }) => long);
    this.#legLength = lengths.length > 0 ? Math.min(...lengths) : 0;
    this.#life = undefined;
  }

  /** Lets time pass, in which it came here with this in mind. */
  go(seconds: number, place: Place, groundAt: GroundAt, mind: Mind = {}) {
    this.#mind = mind;
    const last = this.#last;
    this.#last = place;
    const isPutThere = !last || Math.hypot(place.x - last.x, place.z - last.z) > FAR_METRES;
    if (!this.#life || isPutThere) this.#life = this.#begin(place, groundAt);
    else {
      const ticks = Math.ceil(seconds / LONGEST_TICK - 1e-6);
      for (let i = 1; i <= ticks; i++) {
        const share = i / ticks;
        const now = {
          x: last.x + (place.x - last.x) * share,
          z: last.z + (place.z - last.z) * share,
          heading: place.heading,
        };
        this.#tick(this.#life, seconds / ticks, now, groundAt);
      }
    }
    this.#draw(this.#life, seconds, groundAt);
  }

  #begin(place: Place, groundAt: GroundAt): Life {
    const rest = this.#rest;
    const going = new Going(place);
    const lively = this.#calm ? 0 : 1;
    const hips = this.#legs
      .filter(({ pair, side }) => pair >= 0 && side === 'left')
      .sort((a, b) => a.pair - b.pair)
      .map(({ hip }) => hip.z);
    const winds = amounts.slither.value * (this.#calm ? CALM.slither : 1);
    const isCarried = hips.length > 0;
    const back = isCarried
      ? new Back(rest, this.#legLength, hips, {
          lively: lively * amounts.back.value,
          shifts: this.#roomToLean(),
          stiff: this.#stiff,
        })
      : undefined;
    return {
      going,
      treads: new Going(place),
      feet: isCarried
        ? new Feet(this.#walking, this.#run, going, this.#lieAlong(going, groundAt))
        : undefined,
      back,
      slither: isCarried
        ? undefined
        : new Slither(
            rest,
            going,
            winds,
            this.#legs.map(({ piece }) => piece),
          ),
      hips: this.#walking.map(({ hip }) => hip),
      round: benderFor(rest, isCarried),
      tail: new Tail(rest, going.yaw, lively * amounts.tail.value),
      head: new Head(
        rest,
        this.#random,
        amounts.head.value * (this.#calm ? CALM.head : 1),
        this.#down(back),
      ),
      seconds: 0,
      breaths: 0,
      effort: 0,
      sunk: 0,
      thrown: { height: 0, speed: 0 },
    };
  }

  /** How it bends down to eat. */
  #down(back: Back | undefined) {
    const rest = this.#rest;
    return reachDown(rest, ({ neck, head, bow }) => {
      // A back that nothing has moved yet is at rest, but for its neck.
      const end = back?.pose({ yaw: 0, pitch: neck }, bow).trunk.at(-1)?.y ?? neckOf(rest);
      return noseOver(rest, end, head);
    });
  }

  /**
   * How far its hips can go to the side, over the feet it stands on. A long leg beside a short one is folded already,
   * and one that can't fold any further would push its foot away.
   */
  #roomToLean() {
    const level = () => 0;
    const fits = (metres: number) =>
      this.#walking.every((leg) =>
        [metres, -metres].every((aside) => {
          const hip = { ...leg.hip, x: leg.hip.x + aside };
          return this.#bent(leg, hip, leg.ankle, level).deep <= 0;
        }),
      );
    // Outward from where it stands: once a hip is past its foot, the leg would fit again.
    const most = LEANS_ASIDE * this.#legLength;
    let room = 0;
    while (room < most && fits(Math.min(most, room + LEAN_STEP))) room += LEAN_STEP;
    return Math.min(most, room);
  }

  /** One short moment: where it is, its feet, its back, and then all that only follows. */
  #tick(life: Life, seconds: number, place: Place, groundAt: GroundAt) {
    const { going, treads, back, feet, slither, head, tail } = life;
    this.#tread(life, seconds, place, groundAt);
    going.go(seconds, place);
    life.seconds += seconds;
    const natural = Math.sqrt(9.81 * (this.#legLength || 0.4));
    const pace = (feet ? treads : going).speed / natural;
    const moving = smooth(0.02, 0.25, pace);
    const run = smooth(0.7, 3, pace);
    life.effort = damp(life.effort, 0.25 * moving + 0.75 * run, 0.9, seconds);
    const { resting, running } = BREATHS_PER_SECOND;
    life.breaths += mix(resting, running, life.effort) * seconds;

    let jolt = 0;
    if (back && feet) {
      feet.go(seconds, treads, this.#lieAlong(going, groundAt), life.hips);
      const pressed = this.#inPairs(feet.pressed);
      const { moves, curl } = feet.rhythm;
      back.go(seconds, treads, { moving, run, time: life.seconds }, pressed, {
        usual: feet.usualLoad,
        moves,
        curl,
      });
      const height = back.rises.front;
      const speed = (height - life.thrown.height) / seconds;
      jolt = (speed - life.thrown.speed) / seconds;
      life.thrown = { height, speed };
      const pose = back.pose(head.neck, head.bow);
      if (feet.rhythm.running > 0)
        life.hips = this.#walking.map(({ hip, piece }) => carried(hip, piece, this.#rest, pose));
      tail.go(seconds, this.#tailRoot(life, pose.turns), moving);
    }
    slither?.go(seconds, going);
    const { eats, droops, watches } = this.#mind;
    head.go(seconds, going, moving, jolt, {
      eats,
      droops,
      watches: watches && turnTo(watches, going, neckOf(this.#rest), groundAt),
    });
  }

  /** Takes its feet this much further, but for the share of the way that water carries it. */
  #tread({ going, treads }: Life, seconds: number, place: Place, groundAt: GroundAt) {
    const { afloat = 0 } = groundAt(place.x, place.z);
    const [before, trodden] = [going.goal, treads.goal];
    treads.go(seconds, {
      x: trodden.x + (place.x - before.x) * (1 - afloat),
      z: trodden.z + (place.z - before.z) * (1 - afloat),
      heading: place.heading,
    });
  }

  /** How the end of its back is turned in the world, which its tail follows. */
  #tailRoot({ going, back, head }: Life, turns: Turn[]): Turn {
    const { yaw, pitch } = at(turns, 0);
    const thrown = back ? back.rises.rear / this.#legLength : 0;
    return { yaw: going.yaw + yaw, pitch: pitch + 2 * thrown + TAIL_HANGS * head.droop };
  }

  /** What each pair of feet does, on the left and on the right, from the rear. */
  #inPairs(feet: Foot[]): [Foot, Foot][] {
    const pairs: [Foot, Foot][] = [];
    for (const { pair, side, foot } of this.#legs) {
      if (pair < 0) continue;
      const one = at(feet, foot);
      pairs[pair] ??= [one, one];
      at(pairs, pair)[side === 'left' ? 0 : 1] = one;
    }
    return pairs;
  }

  #draw(life: Life, seconds: number, groundAt: GroundAt) {
    const { going, treads, back, feet, slither, head, tail } = life;
    const under = this.#under(this.#lieAlong(going, groundAt), groundAt);
    const rest = this.#rest;
    const { neck, looks, bow } = head;
    const carried = { x: going.x - treads.x, z: going.z - treads.z };
    const ankles = feet?.placed.map(({ spot, lift }, i) =>
      this.#inOwnSpace(
        { x: spot.x + carried.x, z: spot.z + carried.z },
        at(this.#walking, i).ankle.y + lift,
        groundAt,
      ),
    );
    let pose: Pose;
    if (slither) {
      const lying = slither.pose(going);
      // It lies the way it came, and its head can only turn so far from there.
      const ahead = at(lying.turns, lying.turns.length - 1).yaw;
      const yaw = ahead + soft(wrap(looks.yaw - ahead), 0.9);
      pose = { ...lying, head: { yaw, pitch: looks.pitch } };
    } else {
      const leap = feet?.leap ?? 0;
      // As the body goes up in a leap, the neck goes down a little, so that the head goes less far.
      const dips = (leap * STEADIES_LEAP) / this.#half.long;
      const held = (back as Back).pose({ ...neck, pitch: neck.pitch - dips }, bow);
      const upright = { ...held, trunk: held.trunk.map((one) => ({ ...one, y: one.y + leap })) };
      life.sunk = Math.max(
        // In a leap there was more room to sink than there is once it lands.
        Math.min(damp(life.sunk, 0, COMES_UP, seconds), this.#roomBelow(upright.trunk)),
        this.#sinks(life, upright, ankles ?? [], under),
      );
      const trunk = upright.trunk.map((joint) => ({ ...joint, y: joint.y - life.sunk }));
      const standing = { ...upright, trunk };
      const root = this.#tailRoot(life, standing.turns);
      pose = {
        ...standing,
        head: looks,
        tail: tail.joints(at(standing.trunk, 0), root, going.yaw),
      };
    }
    pose = life.round.bend(pose, this.#trunksBy(life, groundAt), seconds, going.yawRate);
    const deep = mix(BREATHS.resting, BREATHS.running, life.effort) * amounts.breath.value;
    const breath = deep * (0.5 - 0.5 * Math.cos(life.breaths * 2 * Math.PI));
    this.volumes = posed(rest, pose, under, breath).concat(
      this.#legs.flatMap((leg) => {
        const ankle = ankles?.[leg.foot];
        if (!back || !feet || !ankle) return this.#carry(leg, pose, under);
        const { yaw } = at(feet.placed, leg.foot);
        const foot = { at: ankle, twist: wrap(yaw - going.yaw) };
        return this.#reach(leg, this.#hip(leg, back, pose, under), foot, under);
      }),
    );
  }

  /** The trunks that its rear could reach, in its own space. */
  #trunksBy({ going: { x, z }, round }: Life, groundAt: GroundAt) {
    const near = this.#trunksNear(x, z, round.reach);
    return new Map(
      near.map((one) => [`${one.x},${one.z}`, { ...one, ...this.#inOwnSpace(one, 0, groundAt) }]),
    );
  }

  /** Puts its space on the ground, along the slope between its ends and between its sides. */
  #lieAlong({ x, z, yaw }: Going, groundAt: GroundAt): Lie & { up: Vector3 } {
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
    return { left, up, ahead };
  }

  /** How high the ground is at a place in its space, since the real ground is not flat. */
  #under({ left, up, ahead }: Lie & { up: Vector3 }, groundAt: GroundAt) {
    return (toLeft: number, toFront: number) => {
      const spot = this.at.clone().addScaledVector(left, toLeft).addScaledVector(ahead, toFront);
      return (groundAt(spot.x, spot.z).height - spot.y) * up.y;
    };
  }

  /** Where something this high above a spot on the ground is in its space. */
  #inOwnSpace({ x, z }: { x: number; z: number }, high: number, groundAt: GroundAt): Point {
    const place = new Vector3(x, groundAt(x, z).height + high, z);
    const { x: left, y, z: ahead } = place.sub(this.at).applyQuaternion(this.turn.clone().invert());
    // Far from the middle of the world, a place on the body is only known to so many digits.
    const exact = (metres: number) => Math.round(metres * 1e7) / 1e7;
    return { x: exact(left), y: exact(y), z: exact(ahead) };
  }

  #hip(leg: Leg, back: Back, pose: Pose, under: Under): Point {
    const hip = carried(leg.hip, leg.piece, this.#rest, pose);
    return { ...hip, y: hip.y + under(hip.x, hip.z) + back.hipRise(leg.pair, leg.hip.x) };
  }

  /**
   * How far a body sinks for its legs to reach their feet, but no further than its steps count on. A foot that is still
   * too far away then follows, or a body that suddenly goes fast would be pulled down to the ground.
   */
  #sinks({ back }: Life, pose: Omit<Pose, 'head' | 'tail'>, ankles: Point[], under: Under) {
    const still = { ...pose, head: { yaw: 0, pitch: 0 }, tail: [] };
    const wished = this.#walking.map((leg, i) => {
      const ankle = at(ankles, i);
      const hip = this.#hip(leg, back as Back, still, under);
      const across = Math.hypot(ankle.x - hip.x, ankle.z - hip.z);
      const down = Math.sqrt(Math.max(0, (leg.long * STRAIGHT) ** 2 - across ** 2));
      return hip.y - ankle.y - down;
    });
    const most = Math.min(...this.#walking.map(({ sinks }) => sinks));
    return Math.max(0, Math.min(Math.max(...wished), most, this.#roomBelow(pose.trunk)));
  }

  /** How far a back that is held like this can go down before it is on the ground. */
  #roomBelow(trunk: Point[]) {
    return Math.max(0, Math.min(...trunk.map(({ y }, i) => y - at(this.#rest.thick, i) - CLEAR)));
  }

  /** A leg that hangs goes where the body goes. */
  #carry(leg: Leg, pose: Pose, under: Under): Volume[] {
    const at = (place: Point) => carried(place, leg.piece, this.#rest, pose);
    const hip = at(leg.hip);
    const up = { x: 0, y: under(hip.x, hip.z), z: 0 };
    const ankle = add(at(leg.ankle), up);
    // A body that crouches could press a foot that hangs just above the ground into it.
    const deep = under(ankle.x, ankle.z) + leg.pieces.shin.toRadius - ankle.y;
    if (deep > 0)
      return this.#reach(
        leg,
        add(hip, up),
        { at: { ...ankle, y: ankle.y + deep }, twist: 0 },
        under,
      );
    return Object.values(leg.pieces).map((one) => ({
      ...one,
      from: add(at(one.from), up),
      to: add(at(one.to), up),
    }));
  }

  /** A leg from its hip to its foot, which is turned this far to its left. */
  /** A leg from its hip to where its foot should be, or as little further out as it takes to keep it off the ground. */
  #reach(leg: Leg, hip: Point, foot: { at: Point; twist: number }, under: Under): Volume[] {
    let bent = this.#bent(leg, hip, foot.at, under);
    if (bent.deep > 0) {
      const { x, y, z } = minus(foot.at, hip);
      const out = leg.side === 'left' ? 1 : -1;
      const most = Math.sqrt(Math.max(0, (leg.long * STRAIGHT) ** 2 - y ** 2 - z ** 2)) - x * out;
      let [near, far] = [0, Math.max(0, most)];
      while (far - near > EXACT) {
        const metres = (near + far) / 2;
        const { deep } = this.#bent(leg, hip, add(foot.at, { x: out, y: 0, z: 0 }, metres), under);
        if (deep > 0) near = metres;
        else far = metres;
      }
      bent = this.#bent(leg, hip, add(foot.at, { x: out, y: 0, z: 0 }, far), under);
    }
    const { knee, ankle } = bent;
    const { twist } = foot;
    const { thigh, shin, foot: own } = leg.pieces;
    const sole = (place: Point) =>
      add(ankle, turned(minus(place, leg.ankle), { yaw: twist, pitch: 0 }));
    return [
      { ...thigh, from: hip, to: knee },
      { ...shin, from: knee, to: ankle },
      { ...own, from: sole(own.from), to: sole(own.to) },
    ];
  }

  /** The knee and the ankle of a leg that goes from its hip toward a place, and how much too deep they are. */
  #bent(leg: Leg, hip: Point, wish: Point, under: Under) {
    const line = minus(wish, hip);
    const shortest = Math.abs(leg.thigh - leg.shin) * 1.01;
    const reach = clamp(size(line), shortest, leg.long * STRAIGHT);
    const down = unit(line);
    const along = (leg.thigh ** 2 - leg.shin ** 2 + reach ** 2) / (2 * reach);
    const off = Math.sqrt(Math.max(0, leg.thigh ** 2 - along ** 2));
    const bend = unit(add(leg.bend, down, -dot(leg.bend, down)));
    const middle = add(hip, down, along);
    // A knee that would go into the ground turns up.
    const wished = add(middle, bend, off);
    const lowest = under(wished.x, wished.z) + leg.pieces.thigh.toRadius;
    const knee = add(middle, atLeastUp(bend, down, (lowest - middle.y) / (off || 1)), off);
    const ankle = add(hip, down, reach);
    // A leg can only be folded so far. Then its foot ends up below the place where it should be.
    return { knee, ankle, deep: Math.max(lowest - knee.y, wish.y - ankle.y) - 0.001 };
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
