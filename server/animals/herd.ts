import type { Body } from '@terrain/shared/movement/bodies-apart.ts';
import { NO_SIZE } from '@terrain/shared/movement/body-size.ts';
import type { Pace } from '@terrain/shared/movement/walk.ts';
import {
  type Activity,
  type Animal,
  type Around,
  about,
  apart,
  type Deed,
  type Spot,
} from './animal.ts';
import { flee } from './flee.ts';
import { type Footing, footingFor } from './footing.ts';
import { go } from './going.ts';
import { graze } from './graze.ts';
import type { Kind, Temper } from './kinds.ts';
import type { Player } from './players.ts';
import { rest } from './rest.ts';
import { stepAside } from './step-aside.ts';
import { visit } from './visit.ts';
import { wander } from './wander.ts';
import { watch } from './watch.ts';

/** Everything that animals can do. What can't wait comes first. */
const ACTIVITIES: readonly Activity[] = [flee, stepAside, watch, visit, graze, wander, rest];
/** An animal that has just come to be has done nothing yet, and so it is done with it. */
const NOTHING: Deed = { next: () => undefined };
const TRIES = 200;

export const bodyOf = ({ place, size }: Animal): Body => ({ ...place, ...size });
/** The ground that others leave free for an animal: where it is, and where it would stop. */
export const groundOf = (animal: Animal): Body[] => {
  const { place, stopsAt, size } = animal;
  return stopsAt === place ? [bodyOf(animal)] : [bodyOf(animal), { ...stopsAt, ...size }];
};

function begin(animal: Animal, activity: Activity, around: Around) {
  animal.activity = activity;
  animal.deed = activity.begin(animal, around);
}

/** A group of one kind that lives together. It has one spot at a time where it grazes, and moves on now and then. */
export class Herd {
  readonly animals: Animal[] = [];
  readonly #home: Spot;
  readonly #temper: Temper;
  readonly #footing: Footing;
  readonly #chance: () => number;
  #now = 0;
  #spot: Spot;
  #staysFor: number;

  constructor({ home }: Kind, temper: Temper, pace: Pace, chance: () => number) {
    this.#home = home;
    this.#temper = temper;
    this.#footing = footingFor(pace);
    this.#chance = chance;
    this.#spot = this.#newSpot();
    this.#staysFor = about(temper.staySeconds, chance);
    for (let i = 0; i < temper.groupSize; i++) {
      const { x, z } = this.#firmPlace(this.#spot, temper.togetherMetres);
      const place = { x, z, heading: 2 * Math.PI * chance() };
      const { size = NO_SIZE } = pace;
      this.animals.push({
        place,
        stopsAt: place,
        pace,
        size,
        speed: 0,
        covered: 0,
        turning: 0,
        slant: 0,
        briskness: 1,
        mind: {},
        deed: NOTHING,
      });
    }
  }

  /** Lets time pass among these players, and those of other groups. */
  tick(seconds: number, players: readonly (Body & Player)[], strangers: readonly Body[]) {
    this.#now += seconds;
    this.#staysFor -= seconds;
    if (this.#staysFor < 0) {
      this.#spot = this.#newSpot();
      this.#staysFor = about(this.#temper.staySeconds, this.#chance);
    }
    for (const animal of this.animals) {
      const mates = this.animals.filter((one) => one !== animal);
      const around: Around = {
        temper: this.#temper,
        now: this.#now,
        seconds,
        spot: this.#spot,
        home: this.#home,
        mates: mates.map(({ place }) => place),
        taken: mates.flatMap(({ deed }) => deed.goal ?? []),
        players,
        alarms: mates.flatMap(({ deed }) => deed.alarm ?? []),
        bodies: [...mates.flatMap(groundOf), ...players, ...strangers],
        footing: this.#footing,
        chance: this.#chance,
      };
      // Only something that comes before what it does now can interrupt it. So it goes on with what it had in mind.
      const before = animal.activity ? ACTIVITIES.indexOf(animal.activity) : ACTIVITIES.length;
      const urgent = ACTIVITIES.slice(0, before).find((one) => one.isUrgent?.(animal, around));
      if (urgent) begin(animal, urgent, around);
      let wish = animal.deed.next(animal, around, seconds);
      if (!wish) {
        begin(animal, this.#choose(animal, around), around);
        wish = animal.deed.next(animal, around, seconds);
      }
      animal.mind = wish?.mind ?? {};
      go(animal, wish ?? { share: 0 }, around, seconds);
    }
  }

  /** By chance, but the more it feels like something, the sooner it does it. */
  #choose(animal: Animal, around: Around): Activity {
    const appeals = ACTIVITIES.map((one) => one.appeal(animal, around));
    let left = this.#chance() * appeals.reduce((sum, appeal) => sum + appeal, 0);
    const chosen = ACTIVITIES.find((_, i) => {
      left -= appeals[i] ?? 0;
      return left < 0;
    });
    return chosen ?? graze;
  }

  /** So far from the edge of their home that all of them fit round it. */
  #newSpot() {
    const { homeMetres, togetherMetres } = this.#temper;
    return this.#firmPlace(this.#home, Math.max(0, homeMetres - togetherMetres));
  }

  #firmPlace(middle: Spot, within: number): Spot {
    const { apartMetres } = this.#temper;
    for (let i = 0; i < TRIES; i++) {
      const [far, way] = [within * Math.sqrt(this.#chance()), 2 * Math.PI * this.#chance()];
      const spot = { x: middle.x + far * Math.sin(way), z: middle.z + far * Math.cos(way) };
      const isFree = this.animals.every(({ place }) => apart(place, spot) > apartMetres);
      if (isFree && this.#footing.isFirm(spot)) return spot;
    }
    return middle;
  }
}
