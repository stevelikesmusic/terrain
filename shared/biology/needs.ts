import type { Design, Organs } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { BodyTraits } from './body.ts';
import { legCount, tallness } from './legs.ts';
import { workingOrgans } from './organs.ts';
import { partSizes } from './senses.ts';

export type Food = 'plants' | 'meat' | 'insects' | 'litter' | 'fish';

/** The weather a creature is standing in. */
export interface Weather {
  /** Degrees Celsius in the shade. */
  temperature: number;
  /** 0 in the shade or at night, 1 basking in full sun. */
  sunshine: number;
  /** 0 is dry, 1 is soaked. */
  wetness: number;
}

/** What a body needs to keep going, before any running or climbing. */
export interface Needs {
  /** The temperatures it is comfortable in, as it feels them. */
  comfort: { low: number; high: number };
  /** What the weather feels like: warmer in the sun, colder when wet. */
  feels: number;
  /** Share of its full speed that heat, cold and diet leave it, from 0 to 1. */
  pace: number;
  energyPerMinute: number;
  /** Energy in a full stomach of each food. Food it cannot digest gives none and makes it queasy. */
  energyFrom: Record<Food, number>;
  /** How long a meal takes to turn into energy. */
  digestSeconds: number;
  /** Energy in a stomach full of its best food. */
  mostEnergy: number;
  /** Litres in a full drink. */
  mostWater: number;
  /** Minutes a full stomach of its best food lasts. */
  mealMinutes: number;
  /** Litres. */
  waterPerMinute: number;
  /** Minutes a full drink lasts. */
  drinkMinutes: number;
}

export type NeedsTuning = Pick<Tuning, 'heat' | 'needs' | 'food' | 'organs' | 'legs'>;

export function needsOf(
  design: Design,
  { dryWeightKg }: Pick<BodyTraits, 'dryWeightKg'>,
  weather: Weather,
  tuning: NeedsTuning,
): Needs {
  const organs = workingOrgans(design, tuning);
  const comfort = comfortOf(design, weather.wetness, tuning.heat);
  const feels =
    weather.temperature +
    tuning.heat.sunWarmth * weather.sunshine -
    tuning.heat.wetCooling * weather.wetness;
  const tooCold = Math.max(0, comfort.low - feels);
  const tooHot = Math.max(0, feels - comfort.high);

  const energyPerMinute = energyUse(design, dryWeightKg, tooCold, tuning);
  const waterPerMinute =
    waterUse(design, dryWeightKg, tooHot, tuning.needs) * legUpkeep(design, tuning);
  const energyFrom = mealsOf(organs, dryWeightKg, tuning.food);
  const mostEnergy = Math.max(...Object.values(energyFrom));
  const mostWater = tuning.needs.waterHeld * dryWeightKg;
  return {
    comfort,
    feels,
    pace: paceOf(design, tooCold + tooHot, tuning),
    energyPerMinute,
    energyFrom,
    digestSeconds:
      tuning.food.digestSeconds * (organs.diet === 'herbivore' ? tuning.food.herbivoreDigest : 1),
    mostEnergy,
    mostWater,
    mealMinutes: mostEnergy / energyPerMinute,
    waterPerMinute,
    drinkMinutes: mostWater / waterPerMinute,
  };
}

function comfortOf({ blood, covering }: Design, wetness: number, tuning: NeedsTuning['heat']) {
  const thickness = covering.thickness / 100;
  const fur = covering.type === 'fur' ? thickness * (1 - tuning.soakedFurLoss * wetness) : 0;
  const skin = covering.type === 'skin' ? thickness : 0;
  const scales = covering.type === 'scales' ? thickness : 0;
  const [low, high] =
    blood === 'warm' ? [tuning.warmLow, tuning.warmHigh] : [tuning.coldLow, tuning.coldHigh];
  return {
    low: low - tuning.furWarmth * fur - tuning.skinWarmth * skin + tuning.scaleChill * scales,
    high: high - tuning.furOverheat * fur - tuning.skinWarmth * skin + tuning.scaleShade * scales,
  };
}

function paceOf({ blood, organs }: Design, degreesOff: number, { heat, food }: NeedsTuning) {
  const loss = blood === 'warm' ? heat.warmPaceLoss : heat.coldPaceLoss;
  const pace = Math.max(heat.slowest, 1 - loss * degreesOff);
  return organs.diet === 'detritivore' ? pace * food.detritivorePace : pace;
}

/** Big bodies need more in all, but less for each kilogram. */
const bodyNeed = (weightKg: number) => weightKg ** 0.75;

/**
 * Two legs no taller than suits the body are what it is kept for. Every leg beyond two has to be fed and watered
 * too, and so does height.
 */
const legUpkeep = (design: Design, { needs, legs }: NeedsTuning) =>
  (1 + needs.legBurn * Math.max(0, legCount(design) - 2)) *
  (1 + legs.tallBurn * tallness(design, { legs }));

function energyUse(design: Design, weightKg: number, tooCold: number, all: NeedsTuning): number {
  const { needs: tuning } = all;
  const { blood, organs } = design;
  const forOrgans =
    1 +
    (tuning.brainBurn * organs.brain +
      tuning.heartBurn * organs.heart +
      tuning.lungBurn * organs.lungs) /
      100;
  // Eyes and ears have to be fed, as every leg beyond two does.
  const forParts =
    legUpkeep(design, all) *
    (1 + tuning.senseBurn * (partSizes(design, 'eye').total + partSizes(design, 'ear').total));
  // Only warm blood shivers. Cold blood just slows down.
  const forBlood = blood === 'warm' ? tuning.warmBurn * (1 + tuning.shiver * tooCold) : 1;
  return tuning.burn * bodyNeed(weightKg) * forOrgans * forParts * forBlood;
}

function waterUse(
  { blood, organs, covering }: Design,
  weightKg: number,
  tooHot: number,
  tuning: NeedsTuning['needs'],
): number {
  const forLungs = 1 + (tuning.lungWater * organs.lungs) / 100;
  const forBlood = blood === 'warm' ? tuning.warmWater : 1;
  const kept = covering.type === 'scales' ? (tuning.scalesSave * covering.thickness) / 100 : 0;
  const forHeat = 1 + tuning.hotWater * tooHot;
  return tuning.waterLoss * bodyNeed(weightKg) * forLungs * forBlood * (1 - kept) * forHeat;
}

const FOOD_OF: Record<Exclude<Organs['diet'], 'omnivore'>, Food> = {
  herbivore: 'plants',
  carnivore: 'meat',
  insectivore: 'insects',
  detritivore: 'litter',
  piscivore: 'fish',
};

function mealsOf(organs: Organs, weightKg: number, tuning: NeedsTuning['food']) {
  const full = (tuning.stomachSize * weightKg * organs.stomach) / 100;
  const energy = (food: Food, richness: number) => {
    if (organs.diet === 'omnivore') return full * richness * tuning.omnivoreShare;
    return FOOD_OF[organs.diet] === food ? full * richness : 0;
  };
  return {
    plants: energy('plants', 1),
    meat: energy('meat', tuning.meat),
    insects: energy('insects', tuning.insects),
    litter: energy('litter', tuning.litter),
    fish: energy('fish', tuning.fish),
  };
}
