import { type Body, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import type { BodySize } from '@terrain/shared/movement/body-size.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { type Animal, type Around, apart, type Motion, type Wish } from './animal.ts';
import type { Temper } from './kinds.ts';
import { besideAll, gapAhead } from './make-room.ts';
import { type Aim, stopFrom, stride, turnsOn, unevenness } from './stride.ts';
import { wayRound } from './way-round.ts';

/** It slows down over the last of its way, in metres. */
const ARRIVES_OVER = 1;
/** While it still has to turn round, it goes this much slower at most. */
const SLOWEST_TURN = 0.3;
/** It turns this many times faster than the turn it still has to make, in each second, up to its fastest. */
const TURNS_IN = 6;
/** It slows down for someone who is this near ahead of it, in metres, and to this share of its speed. */
const SEES_AHEAD = 0.5;
const SLOWEST_NEAR = 0.25;
/** With somewhere to go, it never goes slower than this, as a share of its walk. */
const SLOWEST = 0.04;
/** How fast it steps sideways when there is no room to turn, as a share of its walk, and which ways it tries. */
const SHUFFLES = 0.3;
/** It faces its way when it has less than this left to turn, in radians. */
const FACES = 0.1;
/** Someone this deep in it is in its way, in metres. */
const ENTERED = 0.01;
const SIDEWAYS = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, Math.PI];

/**
 * Takes an animal a little of the way it wants to go. It starts, stops and turns gently, and turns by walking
 * round, except where there is no way ahead. It never sets a foot in water, or gets into anyone. It only takes a
 * stride after which it could still stop gently, so it slows down in time where there is no way on.
 */
export function go(animal: Animal, wish: Wish, everyone: Around, seconds: number) {
  const { place, size, speed } = animal;
  // One that ran is still quick on its feet until it stands.
  animal.briskness = Math.max(wish.briskness ?? 1, speed > 0 ? animal.briskness : 1);
  const temper = quicker(everyone.temper, animal.briskness);
  // Those too far away to be touched before it could stop don't matter.
  const stopsIn = (speed ** 2 * temper.gentleness * animal.pace.walkMetresPerSecond) / 2;
  const bodies = everyone.bodies.filter(
    (one) => apart(one, place) < reachOf(one) + reachOf(size) + SEES_AHEAD + stopsIn,
  );
  const around = { ...everyone, temper, bodies };
  const turn = wish.to ? turnTo(place.heading, wayRound(animal, wish.to, around)) : 0;
  const turning = limited(turn * TURNS_IN, around.temper.turnSpeed);
  const goal = { speed: speedFor(animal, wish, turn, bodies), turning };
  const next = nextStride(animal, wish, goal, around, seconds);
  if (next && next.speed > 0) Object.assign(animal, next);
  else {
    // Where it can only turn, it does, or it would face the water for good.
    const isHeld = !next && Math.abs(turn) > FACES;
    stand(animal, isHeld ? turning : 0, around, seconds);
  }
}

const quicker = (temper: Temper, times: number): Temper => ({
  ...temper,
  turnSpeed: temper.turnSpeed * times,
  gentleness: temper.gentleness / times,
});

/** How fast it would like to go: slower where it has to turn, near its goal, and behind someone. */
function speedFor(animal: Animal, { to, share }: Wish, turn: number, bodies: readonly Body[]) {
  if (!to) return 0;
  const most = share * Math.min(1, apart(animal.place, to) / ARRIVES_OVER);
  const slower = Math.max(SLOWEST_TURN, Math.cos(turn)) * freeAhead(animal, bodies);
  return Math.min(most, Math.max(SLOWEST, most * slower));
}

type Going = Motion & Pick<Animal, 'stopsAt'>;

/** The stride that it likes best of those it can take and still stop gently. Without any, it is held. */
function nextStride(
  animal: Animal,
  wish: Wish,
  goal: Goal,
  around: Around,
  seconds: number,
): Going | undefined {
  const { temper } = around;
  const strides = aims(animal, wish, goal, temper.turnSpeed * seconds).flatMap(
    (aim) => stride(animal, animal, aim, around, seconds) ?? [],
  );
  for (const one of strides) {
    if (unevenness(animal, one, temper, seconds) > 1) continue;
    const stopsAt = stopFrom(animal, one, around, seconds);
    if (stopsAt) return { ...one, stopsAt };
  }
  return animal.speed > 0 ? mildest(animal, strides) : undefined;
}

/** Someone has just taken its way. Of what it can still do, this changes its pace the least. */
function mildest({ covered }: Animal, strides: Motion[]): Going | undefined {
  const change = (one: Motion) => Math.abs(one.covered - covered);
  const [best] = strides.sort((a, b) => change(a) - change(b));
  return best && { ...best, stopsAt: best.place };
}

/** One that stands turns where it is if it has to. It is moved over gently, except to get out of someone. */
function stand(animal: Animal, turnsTo: number, around: Around, seconds: number) {
  const { place, pace, size } = animal;
  const { temper, footing, bodies } = around;
  const full = pace.walkMetresPerSecond * seconds;
  const beside = (to: Place, share: number) => {
    const there = besideAll(place, to, size, bodies, share * full);
    return there && footing.isFirm(there) ? there : undefined;
  };
  const turning = turnsTo && turnsOn(animal.turning, turnsTo, temper, seconds);
  const heading = place.heading + turning * seconds;
  const body = { ...place, ...size };
  const isEntered = bodies.some((other) => gapBetween(body, other) < -ENTERED);
  const share = isEntered ? temper.asideShare : seconds / temper.gentleness;
  const turned = turning ? beside({ ...place, heading }, share) : undefined;
  const there = turned ?? beside(place, temper.asideShare) ?? place;
  Object.assign(animal, {
    ...{ place: there, stopsAt: there, covered: apart(there, place) / full },
    ...{ speed: 0, slant: 0, turning: turned ? turning : 0 },
  });
}

type Goal = Pick<Aim, 'speed' | 'turning'>;

/** What it may do now, from what it likes best to stopping. */
function aims({ place, speed, slant }: Animal, { to }: Wish, goal: Goal, mostTurn: number): Aim[] {
  const stop = { speed: 0, turning: 0, slant };
  const shuffle = Math.min(goal.speed, SHUFFLES);
  if (speed > 0) {
    // One that steps sideways turns until it walks ahead.
    const straighter = slant - limited(slant, mostTurn);
    const most = Math.abs(slant) > FACES ? shuffle : goal.speed;
    return [
      { ...goal, speed: most, slant: straighter },
      { ...goal, speed: most, slant },
      { ...goal, speed: 0, slant },
      stop,
    ];
  }
  if (!to || goal.speed === 0) return [stop];
  const way = Math.atan2(to.x - place.x, to.z - place.z);
  const sideways = SIDEWAYS.map((turn) => ({
    speed: shuffle,
    slant: turnTo(place.heading, way + turn),
  }));
  return [
    { ...goal, slant: 0 },
    ...sideways.map((aim) => ({ ...aim, turning: goal.turning })),
    ...sideways.map((aim) => ({ ...aim, turning: 0 })),
  ];
}

const reachOf = ({ behind, ahead, room }: BodySize) => Math.max(behind, ahead) + room;

/** It slows down for someone right ahead, but never stops, so that it can go round them. */
function freeAhead({ place, size }: Animal, others: readonly Body[]) {
  return Math.min(
    1,
    Math.max(SLOWEST_NEAR, gapAhead(place, size, others, SEES_AHEAD) / SEES_AHEAD),
  );
}

const limited = (value: number, most: number) => Math.max(-most, Math.min(most, value));
/** The short way round from one heading to another. */
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
