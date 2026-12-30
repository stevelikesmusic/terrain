import { walk } from '@terrain/shared/movement/walk.ts';
import { type Animal, type Around, apart, type Wish } from './animal.ts';
import { wayRound } from './way-round.ts';

/** It slows down over the last of its way, in metres. */
const ARRIVES_OVER = 1;
/** While it still has to turn round, it goes this much slower at most. */
const SLOWEST_TURN = 0.3;
/** It turns this many times faster than the turn it still has to make, in each second, up to its fastest. */
const TURNS_IN = 6;
/** So long it takes until it turns as fast as it can, in seconds. */
const TURN_GENTLENESS = 0.25;
/** Slower than this is standing. */
const HARDLY = 0.01;

/**
 * Takes an animal a little of the way it wants to go. It starts, stops and turns gently, and turns by walking
 * round, except where there is no ground ahead. It never sets a foot in water.
 */
export function go(animal: Animal, wish: Wish, around: Around, seconds: number) {
  const { temper, footing } = around;
  const { place, pace } = animal;
  const turn = wish.to ? turnTo(place.heading, wayRound(place, wish.to, around)) : 0;
  const near = wish.to ? Math.min(1, apart(place, wish.to) / ARRIVES_OVER) : 0;
  const goal = wish.to ? wish.share * near * Math.max(SLOWEST_TURN, Math.cos(turn)) : 0;
  const change = seconds / temper.gentleness;
  animal.speed += limited(goal - animal.speed, change);
  if (animal.speed < HARDLY) {
    animal.speed = 0;
    animal.turning = 0;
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
  if (footing.isFirm(next)) animal.place = { ...next, heading };
  else {
    // It still turns, or it would face the water for good.
    animal.place = { ...place, heading };
    animal.speed = 0;
  }
}

const limited = (value: number, most: number) => Math.max(-most, Math.min(most, value));
/** The short way round from one heading to another. */
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
