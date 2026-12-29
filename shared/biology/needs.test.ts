import { describe, expect, test } from 'vitest';
import type { Design } from '../design/format.ts';
import { change, partsOf, tuning } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { bodyTraits } from './body.ts';
import { type NeedsTuning, needsOf, type Weather } from './needs.ts';

const bodyOf = (design: Design, wetness = 0) =>
  bodyTraits(design, { altitude: 0, wetness, roughness: 0 }, tuning);
const { warmestDay, coldestNight, ridgeCooler } = tuning.climate;
const day: Weather = { temperature: warmestDay, sunshine: 0, wetness: 0 };
const night: Weather = { ...day, temperature: coldestNight };
const ridgeNight: Weather = { ...day, temperature: coldestNight - ridgeCooler };
const needs = (design: Design, weather = day) => needsOf(design, bodyOf(design), weather, tuning);

const bare = change(strider, (d) => {
  d.covering = { type: 'skin', thickness: 0 };
  d.blood = 'warm';
});
const coldBlooded = change(bare, (d) => {
  d.blood = 'cold';
});
const furry = change(bare, (d) => {
  d.covering = { type: 'fur', thickness: 80 };
});
const scaly = change(bare, (d) => {
  d.covering = { type: 'scales', thickness: 80 };
});
const organ = (name: 'heart' | 'lungs' | 'brain' | 'stomach', size: number) =>
  change(bare, (d) => {
    d.organs[name] = size;
  });
const eating = (diet: Design['organs']['diet']) =>
  change(bare, (d) => {
    d.organs.diet = diet;
  });

describe('blood', () => {
  test('warm blood needs much more food and water', () => {
    expect(needs(bare).energyPerMinute).toBeGreaterThan(needs(coldBlooded).energyPerMinute);
    expect(needs(bare).waterPerMinute).toBeGreaterThan(needs(coldBlooded).waterPerMinute);
  });

  test('cold blood slows down far more at night', () => {
    expect(needs(coldBlooded).pace).toBe(1);
    expect(needs(coldBlooded, night).pace).toBeLessThan(needs(bare, night).pace);
  });

  test('basking in the sun wakes a cold-blooded creature up', () => {
    const basking = needs(coldBlooded, { ...night, sunshine: 1 });
    expect(basking.pace).toBeGreaterThan(needs(coldBlooded, night).pace);
  });
});

describe('covering', () => {
  test('a bare warm-blooded creature is fine on an ordinary valley day', () => {
    expect(needs(bare).pace).toBe(1);
  });

  test('fur pays off on the ridge at night, and overheats on a valley day', () => {
    expect(needs(furry, ridgeNight).pace).toBeGreaterThan(needs(bare, ridgeNight).pace);
    expect(needs(furry, ridgeNight).energyPerMinute).toBeLessThan(
      needs(bare, ridgeNight).energyPerMinute,
    );
    expect(needs(furry).pace).toBeLessThan(needs(bare).pace);
    expect(needs(furry).waterPerMinute).toBeGreaterThan(needs(bare).waterPerMinute);
  });

  test('soaked fur loses most of its warmth', () => {
    const wet = { ...ridgeNight, wetness: 1 };
    expect(needs(furry, wet).comfort.low).toBeGreaterThan(needs(furry, ridgeNight).comfort.low);
    expect(needs(furry, wet).pace).toBeLessThan(needs(furry, ridgeNight).pace);
  });

  test('scales save water and stand heat, but are colder than skin and cost more food', () => {
    expect(needs(scaly).waterPerMinute).toBeLessThan(needs(bare).waterPerMinute);
    expect(needs(scaly).comfort.high).toBeGreaterThan(needs(bare).comfort.high);
    expect(needs(scaly).comfort.low).toBeGreaterThan(needs(bare).comfort.low);
    expect(needs(scaly).energyPerMinute).toBeGreaterThan(needs(bare).energyPerMinute);
  });

  test('thick skin is warmer, so it helps in the cold and overheats sooner', () => {
    const thick = change(bare, (d) => {
      d.covering.thickness = 100;
    });
    expect(needs(thick).comfort.low).toBeLessThan(needs(bare).comfort.low);
    expect(needs(thick).comfort.high).toBeLessThan(needs(bare).comfort.high);
  });

  test('soaked fur does not make a bigger stomach or a bigger drink', () => {
    const soaked = needsOf(furry, bodyOf(furry, 1), day, tuning);
    expect(soaked.mostWater).toBe(needs(furry).mostWater);
    expect(soaked.energyFrom).toEqual(needs(furry).energyFrom);
  });

  test('fur saves no water', () => {
    const mild = { ...day, temperature: tuning.heat.warmLow };
    expect(needs(furry, mild).waterPerMinute).toBeGreaterThanOrEqual(
      needs(bare, mild).waterPerMinute,
    );
  });

  test('getting wet cools an overheating creature', () => {
    expect(needs(furry, { ...day, wetness: 1 }).pace).toBeGreaterThan(needs(furry).pace);
  });
});

describe('organs', () => {
  test.each(['heart', 'brain'] as const)('a bigger %s needs more food', (name) => {
    expect(needs(organ(name, 95)).energyPerMinute).toBeGreaterThan(
      needs(organ(name, 20)).energyPerMinute,
    );
  });

  test('bigger lungs lose more water', () => {
    expect(needs(organ('lungs', 95)).waterPerMinute).toBeGreaterThan(
      needs(organ('lungs', 20)).waterPerMinute,
    );
  });

  test('a bigger stomach lasts longer between meals', () => {
    expect(needs(organ('stomach', 95)).mealMinutes).toBeGreaterThan(
      needs(organ('stomach', 20)).mealMinutes,
    );
  });
});

test('a wider body stores more but needs more food and water', () => {
  const wide = change(bare, (d) => {
    for (const s of d.spine) s.width *= 1.5;
  });
  expect(needs(wide).energyFrom.plants).toBeGreaterThan(needs(bare).energyFrom.plants);
  expect(needs(wide).energyPerMinute).toBeGreaterThan(needs(bare).energyPerMinute);
  expect(needs(wide).waterPerMinute).toBeGreaterThan(needs(bare).waterPerMinute);
});

describe('diet', () => {
  test.each([
    ['herbivore', ['plants']],
    ['carnivore', ['meat']],
    ['insectivore', ['insects']],
    ['detritivore', ['litter']],
    ['piscivore', ['fish']],
    ['omnivore', ['plants', 'meat', 'insects', 'litter', 'fish']],
  ] as const)('a %s gets energy only from %j', (diet, foods) => {
    const { energyFrom } = needs(eating(diet));
    const digested = Object.entries(energyFrom).flatMap(([food, energy]) => (energy ? food : []));
    expect(digested.sort()).toEqual([...foods].sort());
  });

  test('an omnivore gets less from every food than the creature made for it', () => {
    const { energyFrom } = needs(eating('omnivore'));
    expect(energyFrom.plants).toBeLessThan(needs(eating('herbivore')).energyFrom.plants);
    expect(energyFrom.meat).toBeLessThan(needs(eating('carnivore')).energyFrom.meat);
    expect(energyFrom.insects).toBeLessThan(needs(eating('insectivore')).energyFrom.insects);
    expect(energyFrom.litter).toBeLessThan(needs(eating('detritivore')).energyFrom.litter);
    expect(energyFrom.fish).toBeLessThan(needs(eating('piscivore')).energyFrom.fish);
  });

  test('a herbivore digests slowly, and a carnivore gets fast, rich energy', () => {
    const [plants, meat] = [needs(eating('herbivore')), needs(eating('carnivore'))];
    expect(plants.digestSeconds).toBeGreaterThan(meat.digestSeconds);
    expect(meat.mealMinutes).toBeGreaterThan(plants.mealMinutes);
  });

  test('an insectivore must eat more often than a herbivore', () => {
    expect(needs(eating('insectivore')).mealMinutes).toBeLessThan(
      needs(eating('herbivore')).mealMinutes,
    );
  });

  test('a detritivore is slower and gets the least energy', () => {
    const litter = needs(eating('detritivore'));
    expect(litter.pace).toBeLessThan(needs(eating('herbivore')).pace);
    expect(litter.mealMinutes).toBeLessThan(needs(eating('insectivore')).mealMinutes);
  });
});

test.each([strider, trundler, ribbon])(
  'example %# gets thirsty before it gets hungry',
  (design) => {
    const { drinkMinutes, mealMinutes } = needs(design);
    expect(drinkMinutes).toBeGreaterThan(0);
    expect(drinkMinutes).toBeLessThan(mealMinutes);
  },
);

/** Round numbers that are not the game's, so that each answer can be worked out by hand. */
describe('a 16 kilogram creature worked out by hand', () => {
  const simple: NeedsTuning = {
    // Room for anything, and nothing extra for legs, lungs or senses: these are worked out further down.
    organs: { chestRoom: 400 },
    legs: { tallFrom: 1, tallBurn: 0 },
    heat: {
      warmLow: 10,
      warmHigh: 30,
      coldLow: 20,
      coldHigh: 40,
      furWarmth: 20,
      furOverheat: 10,
      soakedFurLoss: 0.5,
      scaleShade: 8,
      scaleChill: 3,
      skinWarmth: 4,
      sunWarmth: 6,
      wetCooling: 4,
      warmPaceLoss: 0.1,
      coldPaceLoss: 0.2,
      slowest: 0.3,
    },
    needs: {
      legBurn: 0,
      lungBurn: 0,
      senseBurn: 0,
      burn: 1,
      warmBurn: 2,
      brainBurn: 1,
      heartBurn: 0.5,
      shiver: 0.1,
      waterLoss: 0.1,
      warmWater: 3,
      lungWater: 0.5,
      scalesSave: 0.5,
      hotWater: 0.1,
      waterHeld: 0.2,
      movingBurn: 2,
    },
    food: {
      stomachSize: 4,
      meat: 3,
      fish: 2,
      insects: 0.5,
      litter: 0.25,
      omnivoreShare: 0.5,
      digestSeconds: 10,
      herbivoreDigest: 3,
      detritivorePace: 0.5,
    },
  };
  const warm: Design = {
    ...bare,
    covering: { type: 'skin', thickness: 0 },
    organs: { heart: 50, lungs: 50, gills: 0, brain: 50, stomach: 50, diet: 'herbivore' },
  };
  const cold: Design = { ...warm, blood: 'cold' };
  const wearing = (type: 'skin' | 'fur' | 'scales'): Design => ({
    ...warm,
    covering: { type, thickness: 50 },
  });
  const at = (design: Design, temperature = 20, weather: Partial<Weather> = {}) =>
    needsOf(
      design,
      { dryWeightKg: 16 },
      { temperature, sunshine: 0, wetness: 0, ...weather },
      simple,
    );

  test('16 kg to the power 0.75 is 8, and half a heart and brain add 0.75 to its energy', () => {
    expect(at(cold).energyPerMinute).toBeCloseTo(8 * 1.75, 5);
    expect(at(warm).energyPerMinute).toBeCloseTo(16 * 1.75, 5);
  });

  test('loses a tenth of a litre for each of those 8, and a quarter more for its lungs', () => {
    expect(at(cold).waterPerMinute).toBeCloseTo(0.8 * 1.25, 5);
    expect(at(warm).waterPerMinute).toBeCloseTo(2.4 * 1.25, 5);
    expect(at(wearing('scales')).waterPerMinute).toBeCloseTo(3 * 0.75, 5);
    expect(at(cold).drinkMinutes).toBeCloseTo(3.2, 5);
  });

  test('holds half of 64 units of plants', () => {
    expect(at(warm).energyFrom).toEqual({ plants: 32, meat: 0, insects: 0, litter: 0, fish: 0 });
    expect(at(warm).mealMinutes).toBeCloseTo(32 / 28, 5);
    expect(at(warm).digestSeconds).toBe(30);
  });

  test('an omnivore lasts on its best food', () => {
    const omnivore: Design = { ...warm, organs: { ...warm.organs, diet: 'omnivore' } };
    const { energyFrom, mealMinutes, digestSeconds } = at(omnivore);
    expect(energyFrom).toEqual({ plants: 16, meat: 48, insects: 8, litter: 4, fish: 32 });
    expect(mealMinutes).toBeCloseTo(48 / 28, 5);
    expect(digestSeconds).toBe(10);
  });

  test('is comfortable from 10 to 30 degrees, with fur from 0 to 25, with scales from 11.5 to 34', () => {
    expect(at(warm).comfort).toEqual({ low: 10, high: 30 });
    expect(at(cold).comfort).toEqual({ low: 20, high: 40 });
    expect(at(wearing('fur')).comfort).toEqual({ low: 0, high: 25 });
    expect(at(wearing('scales')).comfort).toEqual({ low: 11.5, high: 34 });
    expect(at(wearing('skin')).comfort).toEqual({ low: 8, high: 28 });
  });

  test('half-soaked fur keeps three quarters of its warmth', () => {
    expect(at(wearing('fur'), 20, { wetness: 0.5 }).comfort).toEqual({ low: 2.5, high: 26.25 });
  });

  test('feels 6 degrees warmer in the sun and 4 colder when soaked', () => {
    expect(at(warm, 20, { sunshine: 0.5 }).feels).toBeCloseTo(23, 5);
    expect(at(warm, 20, { wetness: 0.5 }).feels).toBeCloseTo(18, 5);
  });

  test('2 degrees too cold slows it and makes it shiver, but costs no water', () => {
    const [chilly, fine] = [at(warm, 8), at(warm, 10)];
    expect(fine.pace).toBe(1);
    expect(chilly.pace).toBeCloseTo(0.8, 5);
    expect(chilly.energyPerMinute / fine.energyPerMinute).toBeCloseTo(1.2, 5);
    expect(chilly.waterPerMinute).toBe(fine.waterPerMinute);
  });

  test('2 degrees too hot slows it and makes it thirsty, but costs no energy', () => {
    const [hot, fine] = [at(warm, 32), at(warm, 30)];
    expect(fine.pace).toBe(1);
    expect(hot.pace).toBeCloseTo(0.8, 5);
    expect(hot.waterPerMinute / fine.waterPerMinute).toBeCloseTo(1.2, 5);
    expect(hot.energyPerMinute).toBe(fine.energyPerMinute);
  });

  test('cold blood slows twice as fast and does not shiver', () => {
    expect(at(cold, 18).pace).toBeCloseTo(0.6, 5);
    expect(at(cold, 18).energyPerMinute).toBe(at(cold, 20).energyPerMinute);
  });

  test('never drops below 0.3 of its speed, and a detritivore manages half of that', () => {
    expect(at(cold, -20).pace).toBeCloseTo(0.3, 5);
    const detritivore: Design = { ...cold, organs: { ...cold.organs, diet: 'detritivore' } };
    expect(at(detritivore, 20).pace).toBeCloseTo(0.5, 5);
    expect(at(detritivore, -20).pace).toBeCloseTo(0.15, 5);
  });
});

describe('what a body costs to keep', () => {
  const energy = (design: Design) => needs(design).energyPerMinute;
  const withLegs = (pairs: number) =>
    change(bare, (d) => {
      const legs = d.parts.filter((part) => part.type === 'leg');
      d.parts = d.parts.filter((part) => part.type !== 'leg');
      for (const leg of legs)
        for (let i = 0; i < pairs; i++) d.parts.push({ ...leg, id: 400 + i, along: 10 + 25 * i });
    });
  /** The same body weighed once, so that only the part's own upkeep differs. */
  const upkeep = (design: Design) => needsOf(design, bodyOf(bare), day, tuning).energyPerMinute;

  test('every leg beyond two has to be fed', () => {
    expect(upkeep(withLegs(3))).toBeGreaterThan(upkeep(withLegs(2)));
    expect(upkeep(withLegs(2))).toBeGreaterThan(upkeep(withLegs(1)));
    expect(upkeep(withLegs(0))).toBe(upkeep(withLegs(1)));
  });

  test('and watered', () => {
    const water = (design: Design) => needsOf(design, bodyOf(bare), day, tuning).waterPerMinute;
    expect(water(withLegs(3))).toBeGreaterThan(water(withLegs(2)));
  });

  test('so do legs too tall for the body, in food and water', () => {
    const legged = (length: number) =>
      change(bare, (d) => {
        for (const leg of partsOf(d, 'leg')) leg.length = length;
      });
    const water = (design: Design) => needsOf(design, bodyOf(bare), day, tuning).waterPerMinute;
    expect(upkeep(legged(2000))).toBeGreaterThan(upkeep(legged(300)));
    expect(water(legged(2000))).toBeGreaterThan(water(legged(300)));
    expect(upkeep(legged(300))).toBe(upkeep(legged(200)));
  });

  test('so do big lungs, eyes and ears', () => {
    expect(energy(organ('lungs', 90))).toBeGreaterThan(energy(organ('lungs', 30)));
    const bigEyes = change(bare, (d) => {
      for (const part of d.parts) if (part.type === 'eye') part.length = 150;
    });
    expect(upkeep(bigEyes)).toBeGreaterThan(upkeep(bare));
    const eared = change(bare, (d) => {
      // biome-ignore format: one part per line reads as a table
      d.parts.push({ id: 90, type: 'ear', style: 'round', on: 1, along: 30, around: 45, mirrored: true, length: 250, width: 60, hardness: 0 });
    });
    expect(upkeep(eared)).toBeGreaterThan(upkeep(bare));
  });

  test('a crowded chest leaves the stomach less room', () => {
    const crowded = change(bare, (d) => {
      Object.assign(d.organs, { heart: 100, lungs: 100, gills: 100 });
    });
    expect(needs(crowded).mostEnergy).toBeLessThan(needs(bare).mostEnergy);
  });
});
