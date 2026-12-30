import type { Body } from '@terrain/shared/movement/bodies-apart.ts';
import type { BodySize } from '@terrain/shared/movement/body-size.ts';
import { inside, type Place, walk } from '@terrain/shared/movement/walk.ts';
import { besideAll, gapAhead } from './make-room.ts';
import { type Animal, type Around, apart, type Wish } from './animal.ts';
import { wayRound } from './way-round.ts';

const LOOKS = 8;
/** It slows down over the last of its way, in metres. */
const ARRIVES_OVER = 1;
/** While it still has to turn round, it goes this much slower at most. */
const SLOWEST_TURN = 0.3;
/** It turns this many times faster than the turn it still has to make, in each second, up to its fastest. */
const TURNS_IN = 6;
/** So long it takes until it turns as fast as it can, in seconds. */
const TURN_GENTLENESS = 0.25;
/** It slows down for someone who is this near ahead of it, in metres, and to this share of its speed. */
const SEES_AHEAD = 0.5;
const SLOWEST_NEAR = 0.25;
/** How fast it steps sideways when there is no room to turn, as a share of its walk, and which ways it tries. */
const SHUFFLES = 0.3;
/** It faces its way when it has less than this left to turn, in radians. */
const FACES = 0.1;
const SIDEWAYS = [0, 0.6, -0.6, 1.2, -1.2];
/** Slower than this is standing. */
const HARDLY = 0.02;

/**
 * Takes an animal a little of the way it wants to go. It starts, stops and turns gently, and turns by walking
 * round, except where there is no way ahead. It never sets a foot in water, or gets into anyone.
 */
export function go(animal: Animal, wish: Wish, around: Around, seconds: number) {
  const { temper, footing, bodies } = around;
  const { place, pace, size } = animal;
  // Those too far away to be touched in this tick or the next few don't matter.
  const close = bodies.filter(
    (one) => apart(one, place) < reachOf(one) + reachOf(size) + SEES_AHEAD,
  );
  const turn = wish.to
    ? turnTo(place.heading, wayRound(animal, wish.to, { ...around, bodies: close }))
    : 0;
  const near = wish.to ? Math.min(1, apart(place, wish.to) / ARRIVES_OVER) : 0;
  const goal = wish.to
    ? wish.share * near * Math.max(SLOWEST_TURN, Math.cos(turn)) * freeAhead(animal, close)
    : 0;
  const change = seconds / temper.gentleness;
  animal.speed += limited(goal - animal.speed, change);
  const most = temper.asideShare * pace.walkMetresPerSecond * seconds;
  const beside = (to: Place) => {
    // Stepping out of one's way can take it into a stem, and out of that back into them. A few turns of each find
    // the way between, where there is one.
    let want = to;
    for (let look = 0; look < LOOKS; look++) {
      const there = besideAll(place, want, size, close, most);
      if (there && footing.isFirm(there)) return there;
      want = inside(there ?? want, pace);
    }
    return undefined;
  };
  if (animal.speed < HARDLY) {
    animal.speed = 0;
    animal.turning = 0;
    // Also one that stands makes room for someone who is in it.
    animal.place = beside(place) ?? place;
    return;
  }
  const turning = limited(turn * TURNS_IN, temper.turnSpeed);
  const harder = (temper.turnSpeed * seconds) / TURN_GENTLENESS;
  animal.turning += limited(turning - animal.turning, harder);
  const heading = place.heading + animal.turning * seconds;
  const push = {
    x: Math.sin(heading) * animal.speed,
    z: Math.cos(heading) * animal.speed,
    run: false,
  };
  const next = walk(place, push, pace, seconds);
  // At a trunk, `walk` turns a body at once. An animal has seen it coming, and turns no faster than it can.
  const there = beside({ ...next, heading });
  if (there) {
    animal.place = there;
    return;
  }
  animal.speed = 0;
  // It still turns, or it would face the water for good. Once that is no help, or has no room, it steps sideways.
  const turned = beside({ ...place, heading });
  if (!turned) animal.turning = 0;
  const isTurning = turned && Math.abs(turn) > FACES;
  animal.place = isTurning
    ? turned
    : (firstOf(sideways(animal, wish, seconds), beside) ?? turned ?? place);
}

/** Small steps towards where it wants to go, without turning, from the straightest to the furthest round. */
function sideways({ place, pace }: Animal, { to }: Wish, seconds: number): Place[] {
  if (!to) return [];
  const metres = SHUFFLES * pace.walkMetresPerSecond * seconds;
  const way = Math.atan2(to.x - place.x, to.z - place.z);
  return SIDEWAYS.map((turn) => ({
    x: place.x + Math.sin(way + turn) * metres,
    z: place.z + Math.cos(way + turn) * metres,
    heading: place.heading,
  }));
}

function firstOf<T>(all: T[], find: (one: T) => T | undefined): T | undefined {
  for (const one of all) {
    const found = find(one);
    if (found) return found;
  }
  return undefined;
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
