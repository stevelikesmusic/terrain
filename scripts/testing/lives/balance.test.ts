import { describe, expect, test } from 'vitest';
import { type Design, DIETS } from '../../../shared/design/format.ts';
import { brokenRules } from '../../../shared/design/rules.ts';
import { change, partsOf, tuning } from '../../../shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '../../../shared/testing/examples.ts';
import { live } from './life.ts';
import { ZONES } from './zones.ts';

/**
 * The balance we want from the game's own numbers. If one of these fails after a change to the tuning file, the new
 * numbers have broken a promise to the player, so change the numbers.
 */
const LIFE = 45;
const zones = Object.keys(ZONES) as (keyof typeof ZONES)[];
const lifeIn = (design: Design, zone: keyof typeof ZONES) =>
  live(design, [{ zone: ZONES[zone], minutes: LIFE }], tuning);
const eating = (design: Design, diet: Design['organs']['diet']) =>
  change(design, (d) => {
    d.organs.diet = diet;
  });
const bestLife = (design: Design) =>
  zones
    .map((zone) => ({ zone, ...lifeIn(design, zone) }))
    .filter(({ ranOutOf }) => !ranOutOf)
    .sort((a, b) => a.searching - b.searching)[0];

/** Warm, furry and broad-chested, on six sturdy legs. */
const mountaineer = change(strider, (d) => {
  d.covering = { type: 'fur', thickness: 60 };
  d.organs.lungs = 90;
  for (const leg of partsOf(strider, 'leg').slice(0, 1))
    d.parts.push({ ...leg, id: 201, along: 40 }, { ...leg, id: 202, along: 70 });
});

describe('a creature in a place that suits it', () => {
  test.each(DIETS.map((diet) => [diet, diet === 'piscivore' ? ribbon : strider] as const))(
    'a %s lives a full life, with two thirds of it free for play',
    (diet, body) => {
      expect(bestLife(eating(body, diet))?.searching).toBeLessThan(1 / 3);
    },
  );

  test('one that is built for the ridge lives a full life there', () => {
    const { ranOutOf, searching } = lifeIn(mountaineer, 'ridge');
    expect(ranOutOf).toBeUndefined();
    expect(searching).toBeLessThan(0.4);
  });

  test('fur and big lungs make its life easier on the ridge, and harder by the river', () => {
    const lowlander = change(mountaineer, (d) => {
      d.covering = { type: 'skin', thickness: 0 };
      d.organs.lungs = 50;
    });
    const searching = (design: Design, zone: 'ridge' | 'riverbank') =>
      lifeIn(design, zone).searching;
    expect(searching(mountaineer, 'ridge')).toBeLessThan(searching(lowlander, 'ridge'));
    expect(searching(mountaineer, 'riverbank')).toBeGreaterThan(searching(lowlander, 'riverbank'));
  });
});

/** Bare-skinned and finned, with gills, small lungs and the two legs it was born with. */
const wader = change(strider, (d) => {
  d.covering = { type: 'skin', thickness: 10 };
  Object.assign(d.organs, { lungs: 40, gills: 25 });
  // biome-ignore format: one part per line reads as a table
  d.parts.push({ id: 203, type: 'fin', style: 'smooth', on: 2, along: 90, around: 0, mirrored: false, length: 400, width: 300, hardness: 5 });
});

describe('what suits one place costs something in another', () => {
  test('both creatures are ones a player could build', () => {
    expect(brokenRules(mountaineer)).toEqual([]);
    expect(brokenRules(wader)).toEqual([]);
  });

  test.each(['riverbank', 'deep water'] as const)(
    'by the %s, a creature built for the ridge does clearly worse than one built for the river',
    (zone) => {
      expect(lifeIn(mountaineer, zone).searching).toBeGreaterThan(
        1.25 * lifeIn(wader, zone).searching,
      );
    },
  );

  test('and on the ridge it is the other way round', () => {
    expect(lifeIn(wader, 'ridge').searching).toBeGreaterThan(
      1.25 * lifeIn(mountaineer, 'ridge').searching,
    );
  });
});

/** A body built for a place is not only for one way of eating. */
test.each(['carnivore', 'detritivore'] as const)(
  'on the ridge, a %s built for it does clearly better than one built for the river',
  (diet) => {
    expect(lifeIn(eating(wader, diet), 'ridge').searching).toBeGreaterThan(
      1.25 * lifeIn(eating(mountaineer, diet), 'ridge').searching,
    );
  },
);

test('no example is the best in every zone', () => {
  const winners = zones.map((zone) => {
    const lives = [strider, trundler, ribbon, mountaineer].map((d) => lifeIn(d, zone));
    return lives.indexOf(lives.reduce((a, b) => (b.searching < a.searching ? b : a)));
  });
  expect(new Set(winners).size).toBeGreaterThan(1);
});

describe('a creature in the wrong place', () => {
  const bodies = [strider, trundler, ribbon].flatMap((body) =>
    DIETS.map((diet) => [body.blood, diet, eating(body, diet)] as const),
  );

  test.each(bodies)(
    'a %s-blooded %s can visit the ridge for 4 minutes without weakening',
    (_, __, design) => {
      const { worst } = live(design, [{ zone: ZONES.ridge, minutes: 4 }], tuning);
      expect(['fine', 'warned']).toContain(worst);
    },
  );

  test.each(bodies)('a %s-blooded %s is always saved by leaving once it slows', (_, __, design) => {
    const home = bestLife(design)?.zone ?? 'riverbank';
    const isSaved = (away: keyof typeof ZONES) => {
      for (let minutes = 1; minutes <= 30; minutes++) {
        const stay = { zone: ZONES[away], minutes };
        if (['slow', 'weak', 'dead'].includes(live(design, [stay], tuning).worst))
          return !live(design, [stay, { zone: ZONES[home], minutes: 15 }], tuning).ranOutOf;
      }
      return true;
    };
    expect(zones.filter((away) => !isSaved(away))).toEqual([]);
  });
});

/** The same mountaineer on the two legs it was born with. */
const onTwoLegs = change(mountaineer, (d) => {
  d.parts = d.parts.filter((part) => part.id !== 201 && part.id !== 202);
});

describe('how many legs to have, and how long', () => {
  test('six are better than two on the steep, rough ridge', () => {
    expect(lifeIn(mountaineer, 'ridge').searching).toBeLessThan(
      lifeIn(onTwoLegs, 'ridge').searching,
    );
  });

  test('and two are better than six by the river, where the others only have to be fed', () => {
    const sixLegged = change(strider, (d) => {
      const [leg] = partsOf(strider, 'leg');
      if (leg) d.parts.push({ ...leg, id: 201, along: 40 }, { ...leg, id: 202, along: 70 });
    });
    expect(lifeIn(strider, 'riverbank').searching).toBeLessThan(
      lifeIn(sixLegged, 'riverbank').searching,
    );
  });

  test('longer legs find food sooner, until they are too tall for the body', () => {
    const legged = (length: number) =>
      lifeIn(
        change(strider, (d) => {
          for (const leg of partsOf(d, 'leg')) leg.length = length;
        }),
        'riverbank',
      ).searching;
    expect(legged(1000)).toBeLessThan(legged(600));
    expect(legged(1500)).toBeGreaterThan(legged(1000));
  });
});
