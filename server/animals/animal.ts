import type { Body } from '@terrain/shared/movement/bodies-apart.ts';
import type { BodySize } from '@terrain/shared/movement/body-size.ts';
import type { Pace, Place } from '@terrain/shared/movement/walk.ts';
import type { Footing } from './footing.ts';
import type { Temper } from './kinds.ts';
import type { Player } from './players.ts';

export interface Spot {
  x: number;
  z: number;
}

/** What it is looking at, for devices to draw. */
export interface Mind {
  /** It eats, with its head down. */
  eats?: boolean | undefined;
  /** The number of the player that it looks at. */
  watches?: number | undefined;
}

/** How an animal moves at one moment. */
export interface Motion {
  place: Place;
  /** How fast it walks, as a share of its full walk. */
  speed: number;
  /** How fast it really got on, which a trunk or a body beside it makes a little different. */
  covered: number;
  /** How fast it turns, to its left, in radians a second. */
  turning: number;
  /** How far to the left of where it faces it steps, in radians. Walking ahead, that is nothing. */
  slant: number;
}

export interface Animal extends Motion {
  /** Where it would come to a stop now. Others leave that free, so that it can. */
  stopsAt: Place;
  pace: Pace;
  /** The ground that it takes up. */
  size: BodySize;
  /** How many times quicker than usual it moves, until it stands again. */
  briskness: number;
  mind: Mind;
  /** What it is doing, and which of the things that it can do that is. */
  deed: Deed;
  activity?: Activity;
}

/** What an animal knows when it decides what to do. */
export interface Around {
  temper: Temper;
  /** Seconds since its group came to be. */
  now: number;
  /** How long this moment is. */
  seconds: number;
  /** Where its group grazes at the moment. */
  spot: Spot;
  /** The middle of the ground where they live. */
  home: Spot;
  /** The others of its group. */
  mates: readonly Spot[];
  /** Where they are on their way to. */
  taken: readonly Spot[];
  players: readonly Player[];
  /** The players that others of its group are running from. */
  alarms: readonly number[];
  /** Everyone whose body it can't go through. */
  bodies: readonly Body[];
  footing: Footing;
  /** From 0 to 1. */
  chance: () => number;
}

/** Where an animal wants to go now, and how fast, as a share of its walk. Without a place, it stands. */
export interface Wish {
  to?: Spot;
  share: number;
  /** How many times quicker than usual it turns, starts and stops. */
  briskness?: number;
  mind?: Mind;
}

/** One thing that an animal is doing, from its start to its end. */
export interface Deed {
  /** Where it will end up, for others to leave free. */
  readonly goal?: Spot | undefined;
  /** The player that it runs from now, which sets off the others. */
  readonly alarm?: number | undefined;
  /** What it wants in this tick, or undefined once it is done. */
  next(animal: Animal, around: Around, seconds: number): Wish | undefined;
}

/** One thing that animals can do. What they can do is a list of these, and none knows of the others. */
export interface Activity {
  /** How much an animal with nothing to do feels like this, compared with the others. */
  appeal(animal: Animal, around: Around): number;
  /** Whether this can't wait until it is done with something else. */
  isUrgent?(animal: Animal, around: Around): boolean;
  begin(animal: Animal, around: Around): Deed;
}

export const STANDS: Wish = { share: 0 };

/** The nearest of these to here. */
export const nearestTo = <T extends Spot>(here: Spot, spots: readonly T[]) =>
  spots.reduce<T | undefined>(
    (best, one) => (best && apart(here, best) <= apart(here, one) ? best : one),
    undefined,
  );

export const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** About this long: from half of it to one and a half times as long. */
export const about = (seconds: number, chance: () => number) => seconds * (0.5 + chance());
