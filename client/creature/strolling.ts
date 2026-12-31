import type { Trunk as TreeTrunk } from '@terrain/shared/movement/around-trunks.ts';
import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { type Quaternion, Vector3 } from 'three/webgpu';
import { Back, type Foot } from './back.ts';
import { Feet } from './feet.ts';
import { buildOf } from './gaits/build.ts';
import type { Gait } from './gaits/gait.ts';
import { runOf } from './gaits/gaits.ts';
import { Going } from './going.ts';
import { Head } from './head.ts';
import { bent, jointsOf, type Leg, reach, STRAIGHT, type Under } from './leg.ts';
import { type Mind, turnTo } from './mind.ts';
import { damp, mix, Spring, smooth, soft, wrap } from './numbers.ts';
import { OwnSpace } from './own-space.ts';
import { at, carried, type Pose, pieceAt, posed, type Rest, restOf, type Turn } from './posing.ts';
import type { InWater } from '../world/ripples/ripples.ts';
import { neckOf, noseOver, type Reach, reachMouth } from './mouth-reach.ts';
import { stretchedTo } from './neck-stretch.ts';
import { type Bender, benderFor } from './round-trunks.ts';
import { Slither } from './slither.ts';
import type { StandingBody } from './standing.ts';
import type { Water } from './swims/strokes.ts';
import { Swimming } from './swims/swimming.ts';
import { Tail } from './tail.ts';

/**
 * What a body stands on. `afloat` is how far water carries it there, from 0 to 1, `surface` the height of that
 * water and `bed` that of the ground below it.
 */
export type GroundAt = (
  x: number,
  z: number,
) => {
  height: number;
  afloat?: number;
  surface?: number;
  bed?: number;
};

/** Whoever is further away than this after one frame was put there, and did not walk. */
const FAR_METRES = 2;
/** Springs fly apart in longer steps than this. */
const LONGEST_TICK = 1 / 120;
/** How quickly a body that sank to reach its feet comes up again, for each second. */
const COMES_UP = 6;
/** How far the head turns to a leaf at most, in radians, how much of that the neck does, and how quickly. */
const TO_LEAF = { most: 0.9, neck: 0.6, eagerly: 4 };
/** What is eaten is another when its height differs by this much, in metres. */
const ANOTHER = 0.02;
/** And how quickly it sinks for a foot in the air, which can wait. For one on the ground, it sinks at once. */
const GOES_DOWN = 20;
/** A mouth that stops this far under what it eats doesn't reach it, in metres. */
const SHORT = 0.12;
/** How far above the ground it stays when it sinks, in metres. */
const CLEAR = 0.02;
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
const CALM = { slither: 0.4, head: 0.5, bob: 0.4 };

/** The water answers a body that it carries this far. */
const AFLOAT = 0.3;

const amounts = tuningFile.liveliness;

export interface StrollOptions {
  /** For players who asked their device for less motion. */
  calm?: boolean;
  /** From 0 to 1. Decides where it looks. */
  random?: () => number;
  /** The tree trunks within so many metres, for its rear and its tail to bend round. Without it, there are none. */
  trunksNear?: (x: number, z: number, metres: number) => readonly TreeTrunk[];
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
  swimming: Swimming;
  /** Bends its rear and its tail round trunks. */
  round: Bender;
  seconds: number;
  breaths: number;
  effort: number;
  /** How far it sinks for its legs to reach the ground. */
  sunk: number;
  /** How high its front was thrown a moment ago, and how fast. */
  thrown: { height: number; speed: number };
  /** How far its head is turned to the leaf it eats, in radians. */
  aside: Spring;
  /** How far into stretching its neck to it, from 0 to 1, and the leaf it last did that for. */
  stretch: Spring;
  leaf: Point;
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
  readonly at: Vector3;
  readonly turn: Quaternion;
  volumes: Volume[] = [];
  readonly #space = new OwnSpace();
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
  /** Of the shortest leg that walks, or 0. */
  #legLength = 0;
  #last: Place | undefined;
  #life: Life | undefined;
  #mind: Mind = {};
  #inWater: Omit<InWater, 'feet'> | undefined;
  /** How it holds itself to eat what is this high, and how far ahead of its middle that lies if it has dropped. */
  #eating: { height: number; reach: Reach; ahead: number | undefined } | undefined;

  constructor(
    body: StandingBody,
    { calm = false, random = Math.random, trunksNear = () => [] }: StrollOptions = {},
  ) {
    this.at = this.#space.at;
    this.turn = this.#space.turn;
    this.#trunksNear = trunksNear;
    this.#calm = calm;
    this.#random = random;
    this.take(body);
  }

  /** How it is in the water, if that carries it. */
  get inWater(): InWater | undefined {
    if (!this.#inWater) return undefined;
    const feet = this.volumes
      .filter(({ of }) => of === 'foot')
      .map(({ from }) =>
        new Vector3(from.x, from.y, from.z).applyQuaternion(this.turn).add(this.at),
      );
    return { ...this.#inWater, feet };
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
    this.#space.half = {
      long: Math.max(0.1, ...ends),
      wide: Math.max(0.1, ...this.#legs.map(({ ankle }) => Math.abs(ankle.x))),
    };
    const lengths = this.#legs.filter(({ pair }) => pair >= 0).map(({ long }) => long);
    this.#legLength = lengths.length > 0 ? Math.min(...lengths) : 0;
    this.#life = undefined;
    this.#eating = undefined;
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
        ? new Feet(this.#walking, this.#run, going, this.#space.lieAlong(going, groundAt))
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
      swimming: new Swimming(rest, {
        stiff: this.#stiff,
        winds: !isCarried,
        legs: this.#legs,
        lively: this.#calm ? CALM.bob : 1,
      }),
      hips: this.#walking.map(({ hip }) => hip),
      round: benderFor(rest, isCarried),
      tail: new Tail(rest, going.yaw, lively * amounts.tail.value),
      head: new Head(rest, this.#random, amounts.head.value * (this.#calm ? CALM.head : 1)),
      seconds: 0,
      breaths: 0,
      effort: 0,
      sunk: 0,
      thrown: { height: 0, speed: 0 },
      aside: new Spring(TO_LEAF.eagerly, 1),
      stretch: new Spring(TO_LEAF.eagerly, 1),
      leaf: { x: 0, y: 0, z: 0 },
    };
  }

  /**
   * Where on the ground what it eats lies, when it is too high for its mouth and so has dropped. Undefined when it is
   * eaten where it grows.
   */
  get drops(): { x: number; z: number } | undefined {
    const { eats, food } = this.#mind;
    const ahead = this.#eating?.ahead;
    if (!eats || !food || ahead === undefined || !this.#life) return undefined;
    const { x, z, yaw } = this.#life.going;
    return { x: x + Math.sin(yaw) * ahead, z: z + Math.cos(yaw) * ahead };
  }

  /** How it holds itself to eat. Finding that takes a while, so it is kept until what it eats is another. */
  #toEat({ back, slither, going }: Life, groundAt: GroundAt): Reach {
    const { food } = this.#mind;
    const height = food ? this.#space.place(food, food.up, groundAt).y : 0;
    const known = this.#eating;
    // What has dropped stays down for the rest of the meal.
    if (known && (known.ahead !== undefined || Math.abs(known.height - height) < ANOTHER))
      return known.reach;
    const rest = this.#rest;
    // Without legs to stand on, it lies, and its neck lies where its weight lets it, whichever way it turns.
    const lies = slither?.pose(going).trunk;
    const neckEnd = ({ neck, bow }: Reach) => {
      const trunk = lies ?? back?.pose({ yaw: 0, pitch: neck }, bow).trunk ?? rest.trunk;
      return at(trunk, trunk.length - 1);
    };
    const noseAt = (held: Reach) => noseOver(rest, neckEnd(held).y, held.head);
    let reach = reachMouth(rest, noseAt, height, food?.stays);
    let ahead: number | undefined;
    if (!food?.stays && noseAt(reach) < height - SHORT) {
      reach = reachMouth(rest, noseAt);
      ahead = neckEnd(reach).z + rest.headLong * Math.cos(reach.head);
    }
    this.#eating = { height, reach, ahead };
    return reach;
  }

  /** Which way its head turns to get to the leaf it eats, from straight ahead. */
  #toLeaf(groundAt: GroundAt) {
    const { eats, food } = this.#mind;
    if (!eats || !food?.stays) return 0;
    const { x, z } = this.#space.place(food, food.up, groundAt);
    const way = Math.atan2(x, z - at(this.#rest.trunk, this.#rest.trunk.length - 1).z);
    return Math.max(-TO_LEAF.most, Math.min(TO_LEAF.most, way));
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
          return bent(leg, hip, leg.ankle, level).deep <= 0;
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
    const { yaw } = going;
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
      feet.go(seconds, treads, this.#space.lieAlong(going, groundAt), life.hips);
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
      const pose = back.pose(turnedBy(head.neck, life.aside.value * TO_LEAF.neck), head.bow);
      if (feet.rhythm.running > 0)
        life.hips = this.#walking.map(({ hip, piece }) => carried(hip, piece, this.#rest, pose));
      tail.go(seconds, this.#tailRoot(life, pose.turns), moving);
    }
    slither?.go(seconds, going);
    life.swimming.go(seconds, going.speed, (going.yaw - yaw) / seconds);
    const { eats, droops, watches } = this.#mind;
    if (!eats) this.#eating = undefined;
    // Both on springs, so that the neck starts and stops as gently as the head does.
    life.stretch.go(eats && this.#mind.food?.stays ? 1 : 0, seconds);
    life.aside.go(this.#toLeaf(groundAt), seconds);
    head.go(seconds, going, moving, jolt, {
      eats: eats ? this.#toEat(life, groundAt) : undefined,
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
    const lying = this.#space.lieAlong(going, groundAt);
    const under = this.#space.under(lying, groundAt);
    // Feet that hang in the water reach below what carries the body, down to the real ground.
    const bed = this.#space.under(lying, (x, z) => {
      const { height, bed = height } = groundAt(x, z);
      return { height: bed };
    });
    const rest = this.#rest;
    const { bow } = head;
    const neck = turnedBy(head.neck, life.aside.value * TO_LEAF.neck);
    const looks = turnedBy(head.looks, life.aside.value);
    const carried = { x: going.x - treads.x, z: going.z - treads.z };
    const ankles = feet?.placed.map(({ spot, lift }, i) =>
      this.#space.place(
        { x: spot.x + carried.x, z: spot.z + carried.z },
        at(this.#walking, i).ankle.y + lift,
        groundAt,
      ),
    );
    let pose: Pose;
    if (slither) {
      const wound = slither.pose(going);
      // It lies the way it came, and its head can only turn so far from there.
      const ahead = at(wound.turns, wound.turns.length - 1).yaw;
      const yaw = ahead + soft(wrap(looks.yaw - ahead), 0.9);
      pose = { ...wound, head: { yaw, pitch: looks.pitch } };
    } else {
      const leap = feet?.leap ?? 0;
      // As the body goes up in a leap, the neck goes down a little, so that the head goes less far.
      const dips = (leap * STEADIES_LEAP) / this.#space.half.long;
      const held = (back as Back).pose({ ...neck, pitch: neck.pitch - dips }, bow);
      const upright = { ...held, trunk: held.trunk.map((one) => ({ ...one, y: one.y + leap })) };
      const deep = this.#sinks(life, upright, ankles ?? [], under);
      const most = Math.max(0, ...deep);
      const eased = damp(life.sunk, most, most > life.sunk ? GOES_DOWN : COMES_UP, seconds);
      const standing = deep.filter((_, i) => at(feet?.placed ?? [], i).lift === 0);
      // In a leap there was more room to sink than there is once it lands.
      life.sunk = Math.max(Math.min(eased, this.#roomBelow(upright.trunk)), 0, ...standing);
      const trunk = upright.trunk.map((joint) => ({ ...joint, y: joint.y - life.sunk }));
      const lowered = { ...upright, trunk };
      const root = this.#tailRoot(life, lowered.turns);
      pose = {
        ...lowered,
        head: looks,
        tail: tail.joints(at(lowered.trunk, 0), root, going.yaw),
      };
    }
    const { eats, food } = this.#mind;
    // It keeps the last one as its neck comes back.
    if (eats && food?.stays) {
      const leaf = this.#space.place(food, food.up, groundAt);
      // From one leaf to the next it goes over, unless the neck is not out yet.
      const goes = life.stretch.value < 0.05 ? 1 : 1 - Math.exp(-TO_LEAF.eagerly * seconds);
      life.leaf = {
        x: mix(life.leaf.x, leaf.x, goes),
        y: mix(life.leaf.y, leaf.y, goes),
        z: mix(life.leaf.z, leaf.z, goes),
      };
    }
    pose = stretchedTo(pose, rest, life.leaf, life.stretch.value);
    const water = this.#waterAt(going, groundAt);
    this.#inWater =
      water.afloat > AFLOAT
        ? {
            ...{ x: going.x, z: going.z, level: water.surface + this.at.y, speed: going.speed },
            ...{ width: 2 * rest.widest, pushes: life.swimming.pushes },
          }
        : undefined;
    pose = life.swimming.pose(pose, water);
    pose = life.round.bend(pose, this.#trunksBy(life, groundAt), seconds, going.yawRate);
    const deep = mix(BREATHS.resting, BREATHS.running, life.effort) * amounts.breath.value;
    const breath = deep * (0.5 - 0.5 * Math.cos(life.breaths * 2 * Math.PI));
    this.volumes = posed(rest, pose, under, breath).concat(
      this.#legs.flatMap((leg) => {
        const ankle = ankles?.[leg.foot];
        const isWalking = back && feet && ankle;
        if (!isWalking && water.afloat === 0) return this.#carry(leg, pose, under);
        const hip = isWalking
          ? this.#hip(leg, back, pose, under)
          : this.#hanging(leg.hip, leg, pose, under);
        hip.y += life.swimming.hipRise(leg.hip.x, water);
        const onLand = isWalking ? ankle : this.#hanging(leg.ankle, leg, pose, under);
        const yaw = isWalking ? at(feet.placed, leg.foot).yaw : going.yaw;
        const twist = wrap(yaw - going.yaw) * (1 - water.afloat);
        return reach(leg, hip, { ...life.swimming.hold(leg, hip, onLand, water), twist }, bed);
      }),
    );
  }

  /** The water under its middle, seen in its own space. */
  #waterAt({ x, z }: Going, groundAt: GroundAt): Water {
    const { afloat = 0, surface = 0 } = groundAt(x, z);
    return { afloat, surface: surface - this.at.y };
  }

  /** The trunks that its rear could reach, in its own space. */
  #trunksBy({ going: { x, z }, round }: Life, groundAt: GroundAt) {
    const near = this.#trunksNear(x, z, round.reach);
    return new Map(
      near.map((one) => [`${one.x},${one.z}`, { ...one, ...this.#space.place(one, 0, groundAt) }]),
    );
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
    const room = Math.min(...this.#walking.map(({ sinks }) => sinks), this.#roomBelow(pose.trunk));
    return this.#walking.map((leg, i) => {
      const ankle = at(ankles, i);
      const hip = this.#hip(leg, back as Back, still, under);
      const across = Math.hypot(ankle.x - hip.x, ankle.z - hip.z);
      const down = Math.sqrt(Math.max(0, (leg.long * STRAIGHT) ** 2 - across ** 2));
      return Math.min(hip.y - ankle.y - down, room);
    });
  }

  /** How far a back that is held like this can go down before it is on the ground. */
  #roomBelow(trunk: Point[]) {
    return Math.max(0, Math.min(...trunk.map(({ y }, i) => y - at(this.#rest.thick, i) - CLEAR)));
  }

  /** Where a place on a leg that hangs goes with the body. */
  #hanging(place: Point, leg: Leg, pose: Pose, under: Under): Point {
    const { x, y, z } = carried(place, leg.piece, this.#rest, pose);
    return { x, y: y + under(x, z), z };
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
      return reach(leg, add(hip, up), { at: { ...ankle, y: ankle.y + deep }, twist: 0 }, under);
    return Object.values(leg.pieces).map((one) => ({
      ...one,
      from: add(at(one.from), up),
      to: add(at(one.to), up),
    }));
  }
}

const turnedBy = ({ yaw, pitch }: Turn, aside: number): Turn => ({ yaw: yaw + aside, pitch });

const shifted = (one: Volume, by: Point): Volume => ({
  ...one,
  from: add(one.from, by),
  to: add(one.to, by),
});
