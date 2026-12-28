import { type BodyTraits, bodyTraits } from '../../shared/biology/body.ts';
import { type Food, needsOf } from '../../shared/biology/needs.ts';
import type { Design } from '../../shared/design/format.ts';
import type { Tuning } from '../../shared/tuning/tuning.ts';
import { airTemperature } from '../../shared/world/climate.ts';
import { skyAt } from '../../shared/world/sky.ts';
import { PIECE, type Zone } from './zones.ts';

export interface Life {
  /** Minutes lived, up to the length of the test. */
  minutes: number;
  /** What it ran out of, if it died before the end. */
  ranOutOf: 'food' | 'water' | undefined;
  /** Share of its life spent looking for food and water. The rest is free for play. */
  searching: number;
}

/** It goes looking when it is this empty, and stops when it is this full. */
const HUNGRY = 0.5;
const FULL = 0.9;
/** It drops what it was looking for when it is this empty of the other thing. */
const URGENT = 0.2;
/** Moving uses this many times as much energy as resting. */
const MOVING = 2;

const SPEED = {
  run: 'runSpeed',
  swim: 'swimSpeed',
  climb: 'climbSpeed',
} as const satisfies Record<Zone['travel'], keyof BodyTraits>;

/**
 * One life, a second at a time, by a creature that only looks for what it needs. There is no luck in it, no growing up,
 * no danger and no sprinting yet.
 */
export function live(design: Design, zone: Zone, minutes: number, tuning: Tuning): Life {
  const body = bodyTraits(design, zone, tuning);
  const start = needsAt(design, body, zone, 0, tuning);
  const mostEnergy = Math.max(...Object.values(start.energyFrom));
  const mostWater = tuning.needs.waterHeld * body.weightKg;

  const food = bestFood(start.energyFrom, zone);
  const richness = food ? start.energyFrom[food] / start.stomach : 0;

  let energy = mostEnergy;
  let digesting = 0;
  let water = mostWater;
  let goal: 'food' | 'water' | undefined;
  let metresLeft = 0;
  let searching = 0;

  for (let second = 0; second < minutes * 60; second++) {
    const needs = needsAt(design, body, zone, second, tuning);
    const digested = Math.min(digesting, mostEnergy / needs.digestSeconds);
    digesting -= digested;
    energy += digested - (needs.energyPerMinute / 60) * (goal ? MOVING : 1);
    water -= needs.waterPerMinute / 60;
    if (energy <= 0 || water <= 0)
      return {
        minutes: second / 60,
        ranOutOf: energy <= 0 ? 'food' : 'water',
        searching: searching / Math.max(1, second),
      };

    const fed = (energy + digesting) / mostEnergy;
    const watered = water / mostWater;
    const [scarcest, left] =
      watered < fed ? (['water', watered] as const) : (['food', fed] as const);
    if (goal && goal !== scarcest && left < URGENT) {
      goal = scarcest;
      metresLeft = distanceTo(goal, food, zone);
    }
    if (goal) {
      searching++;
      metresLeft -= body[SPEED[zone.travel]] * needs.pace;
      if (metresLeft > 0) continue;
      if (goal === 'water') water = mostWater;
      else if (food) digesting += Math.min(PIECE[food] * richness, mostEnergy * (1 - fed));
      goal = goal === 'food' && fed < FULL && watered > HUNGRY ? 'food' : undefined;
    } else if (left < HUNGRY) goal = scarcest;
    if (goal && metresLeft <= 0) metresLeft = distanceTo(goal, food, zone);
  }
  return { minutes, ranOutOf: undefined, searching: searching / (minutes * 60) };
}

const distanceTo = (goal: 'food' | 'water', food: Food | undefined, zone: Zone) =>
  goal === 'water' ? zone.metresToWater : ((food && zone.metresToFood[food]) ?? Infinity);

/** What it needs right now, in the sun or in the shade, whichever suits it better. */
function needsAt(design: Design, body: BodyTraits, zone: Zone, second: number, tuning: Tuning) {
  const sky = skyAt(second, tuning.sky);
  const temperature = airTemperature(sky, zone.altitude, tuning.climate);
  const midday = sky.phase === 'day' ? Math.sin(Math.PI * sky.progress) : 0;
  const [shade, sun] = [0, zone.sunshine * midday].map((sunshine) =>
    needsOf(design, body.weightKg, { temperature, sunshine, wetness: zone.wetness }, tuning),
  ) as [ReturnType<typeof needsOf>, ReturnType<typeof needsOf>];
  const stomach = (tuning.food.stomachSize * body.weightKg * design.organs.stomach) / 100;
  return { ...(sun.pace > shade.pace ? sun : shade), stomach };
}

/** The food that gives the most energy for each metre walked to it. */
function bestFood(energyFrom: Record<Food, number>, zone: Zone): Food | undefined {
  const worth = (food: Food) =>
    (energyFrom[food] * PIECE[food]) / (zone.metresToFood[food] ?? Infinity);
  const [best] = (Object.keys(PIECE) as Food[]).sort((a, b) => worth(b) - worth(a));
  return best && worth(best) > 0 ? best : undefined;
}
