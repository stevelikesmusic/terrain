import { type BodyTraits, bodyTraits } from '../../../shared/biology/body.ts';
import { type Food, type Needs, needsOf } from '../../../shared/biology/needs.ts';
import { workingOrgans } from '../../../shared/biology/organs.ts';
import {
  drink,
  eat,
  fullReserves,
  passTime,
  type Reserves,
  type Vigor,
  vigorOf,
} from '../../../shared/biology/reserves.ts';
import type { Design } from '../../../shared/design/format.ts';
import type { Tuning } from '../../../shared/tuning/tuning.ts';
import { airTemperature } from '../../../shared/world/climate.ts';
import { skyAt } from '../../../shared/world/sky.ts';
import { PIECE, type Zone } from './zones.ts';

export interface Life {
  /** Minutes lived, up to the length of the test. */
  minutes: number;
  /** What it ran out of, if it died before the end. */
  ranOutOf: 'food' | 'water' | undefined;
  /** Share of its life spent looking for food and water. The rest is free for play. */
  searching: number;
  /** The worst state it was ever in. */
  worst: Vigor;
}

/** Time spent in one zone before moving on to the next. */
export interface Stay {
  zone: Zone;
  minutes: number;
}

/** It goes looking when it is this empty, and stops when it is this full. */
const HUNGRY = 0.4;
const FULL = 0.9;
/** It drops what it was looking for when it is this empty of the other thing. */
const URGENT = 0.2;

const SPEED = {
  run: 'runSpeed',
  swim: 'swimSpeed',
  climb: 'climbSpeed',
} as const satisfies Record<Zone['travel'], keyof BodyTraits>;

const VIGORS: Vigor[] = ['fine', 'warned', 'slow', 'weak', 'dead'];

/**
 * An adult life, a second at a time, by a creature that only looks for what it needs. There is no luck in it, no
 * growing up, no danger and no sprinting yet.
 */
export function live(design: Design, stays: Stay[], tuning: Tuning): Life {
  let reserves: Reserves | undefined;
  let second = 0;
  let searching = 0;
  let worst: Vigor = 'fine';

  for (const { zone, minutes } of stays) {
    const body = bodyTraits(design, zone, tuning);
    let goal: 'food' | 'water' | undefined;
    let toWater = zone.metresToWater;
    let toFood = foodAround(needsAt(design, body, zone, second, tuning), zone).metres;
    const end = second + minutes * 60;

    for (; second < end; second++) {
      const needs = needsAt(design, body, zone, second, tuning);
      const food = foodAround(needs, zone);
      reserves = passTime(
        reserves ?? fullReserves(needs),
        needs,
        1,
        { isMoving: goal !== undefined, isProtected: false },
        tuning,
      );
      const { vigor, pace } = vigorOf(reserves, needs, tuning.reserves);
      if (VIGORS.indexOf(vigor) > VIGORS.indexOf(worst)) worst = vigor;
      if (vigor === 'dead') {
        const ranOutOf = reserves.thirst >= 1 ? 'water' : 'food';
        return { minutes: second / 60, ranOutOf, searching: searching / second, worst };
      }

      const share = {
        food: (reserves.energy + reserves.digesting) / needs.mostEnergy,
        water: reserves.water / needs.mostWater,
      };
      const sooner = diesSooner(reserves, needs, tuning);
      const other = goal === 'food' ? 'water' : 'food';
      if (!goal) goal = share[sooner] < HUNGRY ? sooner : undefined;
      else if (other === sooner && share[other] < URGENT) goal = other;
      if (!goal) continue;

      searching++;
      const metres = body[SPEED[zone.travel]] * needs.pace * pace;
      if (goal === 'water') {
        toWater -= metres;
        if (toWater > 0) continue;
        reserves = drink(reserves, needs);
        // What is left of the step counts towards the next trip.
        toWater += zone.metresToWater;
        goal = undefined;
      } else {
        toFood -= metres;
        if (toFood > 0) continue;
        reserves = eat(reserves, food.energy, needs);
        toFood += food.metres;
        if (share.food >= FULL) goal = undefined;
      }
    }
  }
  return { minutes: second / 60, ranOutOf: undefined, searching: searching / second, worst };
}

/** Which would kill it first if it found nothing more. */
function diesSooner(reserves: Reserves, needs: Needs, { needs: n, reserves: r }: Tuning) {
  const food =
    (reserves.energy + reserves.digesting) / (needs.energyPerMinute * n.movingBurn) +
    (1 - reserves.hunger) * r.starveMinutes;
  const water = reserves.water / needs.waterPerMinute + (1 - reserves.thirst) * r.parchMinutes;
  return water < food ? 'water' : 'food';
}

/** What it needs right now, in the sun or in the shade, whichever suits it better. */
function needsAt(design: Design, body: BodyTraits, zone: Zone, second: number, tuning: Tuning) {
  const sky = skyAt(second, tuning.sky);
  const temperature = airTemperature(sky, zone.altitude, tuning.climate);
  const midday = sky.phase === 'day' ? Math.sin(Math.PI * sky.progress) : 0;
  const [shade, sun] = [0, zone.sunshine * midday].map((sunshine) =>
    needsOf(design, body, { temperature, sunshine, wetness: zone.wetness }, tuning),
  ) as [Needs, Needs];
  const stomach =
    (tuning.food.stomachSize * body.dryWeightKg * workingOrgans(design, tuning).stomach) / 100;
  return { ...(sun.pace > shade.pace ? sun : shade), stomach };
}

/** How far apart the pieces of food it can digest are, and the energy in an average one. */
function foodAround({ energyFrom, stomach }: Needs & { stomach: number }, zone: Zone) {
  let perMetre = 0;
  let energyPerMetre = 0;
  for (const food of Object.keys(PIECE) as Food[]) {
    const metres = zone.metresToFood[food];
    if (!metres || !energyFrom[food]) continue;
    perMetre += 1 / metres;
    energyPerMetre += (PIECE[food] * energyFrom[food]) / stomach / metres;
  }
  return perMetre
    ? { metres: 1 / perMetre, energy: energyPerMetre / perMetre }
    : { metres: Infinity, energy: 0 };
}
