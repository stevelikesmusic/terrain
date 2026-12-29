import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Design, Part, PartType } from '../design/format.ts';
import { PARTS } from '../design/limits.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import { randomDesign } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { type BodyTraits, type BodyTuning, bodyTraits, type Conditions } from './body.ts';

const ordinary: Conditions = { altitude: 0, wetness: 0, roughness: 0 };
const traits = (design: Design, at: Partial<Conditions> = {}) =>
  bodyTraits(design, { ...ordinary, ...at }, tuning);

/** Traits before and after a change, for reading a gain beside its cost. */
function compare(design: Design, edit: (copy: Design) => void, at: Partial<Conditions> = {}) {
  return { before: traits(design, at), after: traits(change(design, edit), at) };
}

const harder = (design: Design) => {
  for (const s of design.spine) s.hardness = 90;
};
const allLegs = (edit: { length?: number; width?: number }) => (design: Design) => {
  for (const leg of partsOf(design, 'leg')) Object.assign(leg, edit);
};
/** The same creature on this many pairs of its first leg, with no feet. */
const withLegs = (design: Design, pairs: number) =>
  change(withoutParts(design, 'leg', 'foot', 'claws'), (copy) => {
    for (const leg of partsOf(design, 'leg').slice(0, 1))
      for (let pair = 0; pair < pairs; pair++) copy.parts.push({ ...leg, id: 100 + pair });
  });
const claws = (edit: { length?: number; sharpness?: number }) => (design: Design) => {
  for (const claw of partsOf(design, 'claws')) Object.assign(claw, edit);
};
const twiceAsLarge = (design: Design) => {
  for (const s of design.spine) {
    s.length *= 2;
    s.width *= 2;
  }
  for (const part of design.parts) {
    part.length *= 2;
    part.width *= 2;
  }
};

test('the same body in the same place always has the same traits', () => {
  expect(traits(strider)).toEqual(traits(change(strider, () => {})));
});

test('every trait of every example is a real, positive number', () => {
  for (const design of [strider, trundler, ribbon])
    for (const [name, value] of Object.entries(traits(design)))
      expect(value, name).toSatisfy((n: number) => Number.isFinite(n) && n >= 0);
});

describe('weight', () => {
  test('a body twice as large in every direction weighs eight times as much', () => {
    const { before, after } = compare(strider, twiceAsLarge);
    expect(after.weightKg / before.weightKg).toBeCloseTo(8, 5);
  });

  test('a soft body with nothing attached weighs what its flesh weighs', () => {
    const bare = change(strider, (d) => {
      d.covering = { type: 'skin', thickness: 0 };
      d.parts = [];
      d.spine = [{ length: 1000, width: 200, depth: 50, bend: 0, hardness: 0 }];
    });
    const litres = Math.PI * 10 * 5 * 100 * 0.001;
    expect(traits(bare).weightKg).toBeCloseTo(litres * tuning.body.fleshKgPerLitre, 5);
  });

  test('harder flesh and harder parts weigh more', () => {
    const { before, after } = compare(strider, harder);
    expect(after.weightKg).toBeGreaterThan(before.weightKg);
    const legs = compare(strider, (d) => {
      for (const leg of partsOf(d, 'leg')) leg.hardness = 100;
    });
    expect(legs.after.weightKg).toBeGreaterThan(legs.before.weightKg);
  });

  test('a mirrored part weighs twice as much as a single one', () => {
    const none = traits(withoutParts(trundler, 'ear')).weightKg;
    const pair = traits(trundler).weightKg;
    const one = compare(trundler, (d) => {
      for (const ear of partsOf(d, 'ear')) ear.mirrored = false;
    }).after.weightKg;
    expect(pair - none).toBeCloseTo(2 * (one - none), 8);
  });

  test('a foot on a mirrored leg counts on both sides', () => {
    const footless = traits(withoutParts(strider, 'foot', 'claws')).weightKg;
    const one = change(strider, (d) => {
      const foot = partsOf(d, 'foot')[0];
      if (foot) Object.assign(foot, { on: 1 });
      d.parts = d.parts.filter(({ type }) => type !== 'claws');
    });
    const both = traits(withoutParts(strider, 'claws')).weightKg;
    expect(both - footless).toBeCloseTo(2 * (traits(one).weightKg - footless), 8);
  });

  test('fins and ears are far lighter than a solid part of the same size', () => {
    const fin = traits(ribbon).weightKg - traits(withoutParts(ribbon, 'fin')).weightKg;
    expect(fin).toBeLessThan(Math.PI * 0.75 * 0.75 * 2);
  });
});

describe('fur', () => {
  const furry = change(strider, (d) => {
    d.covering = { type: 'fur', thickness: 80 };
  });

  test('is heavy when wet, which slows a runner', () => {
    expect(traits(furry, { wetness: 1 }).weightKg).toBeGreaterThan(traits(furry).weightKg);
    expect(traits(furry, { wetness: 1 }).runSpeed).toBeLessThan(traits(furry).runSpeed);
  });

  test('gets heavier the wetter and thicker it is', () => {
    const thin = change(furry, (d) => {
      d.covering.thickness = 20;
    });
    const soaked = traits(furry, { wetness: 1 }).weightKg;
    expect(traits(furry, { wetness: 0.5 }).weightKg).toBeLessThan(soaked);
    expect(traits(thin, { wetness: 1 }).weightKg).toBeLessThan(soaked);
  });

  test('water in the fur is not counted as its own weight', () => {
    expect(traits(furry, { wetness: 1 }).dryWeightKg).toBe(traits(furry).weightKg);
  });

  test.each(['skin', 'scales'] as const)('thicker %s weighs more', (type) => {
    const covered = (thickness: number) =>
      traits(change(strider, (d) => Object.assign(d, { covering: { type, thickness } })));
    expect(covered(100).weightKg).toBeGreaterThan(covered(10).weightKg);
  });

  test('scales weigh more than skin of the same thickness', () => {
    const covered = (type: 'skin' | 'scales') =>
      traits(change(strider, (d) => Object.assign(d, { covering: { type, thickness: 60 } })));
    expect(covered('scales').weightKg).toBeGreaterThan(covered('skin').weightKg);
  });

  test('is the only covering that soaks up water', () => {
    expect(traits(strider, { wetness: 1 }).weightKg).toBe(traits(strider).weightKg);
  });
});

describe('running', () => {
  test('longer legs run faster', () => {
    const { before, after } = compare(strider, allLegs({ length: 1000 }));
    expect(after.runSpeed).toBeGreaterThan(before.runSpeed);
  });

  test('thicker legs run faster until they are strong enough, then only add weight', () => {
    const thin = compare(strider, allLegs({ width: 60 })).after;
    expect(thin.runSpeed).toBeLessThan(traits(strider).runSpeed);
    const strong = compare(strider, allLegs({ width: 300 })).after;
    const stronger = compare(strider, allLegs({ width: 340 })).after;
    expect(stronger.runSpeed).toBeCloseTo(strong.runSpeed, 8);
    expect(stronger.weightKg).toBeGreaterThan(strong.weightKg);
  });

  test('a wide body on the same legs is stronger but slower', () => {
    const { before, after } = compare(strider, (d) => {
      for (const s of d.spine) s.width *= 1.6;
    });
    expect(after.strengthKg).toBeGreaterThan(before.strengthKg);
    expect(after.runSpeed).toBeLessThan(before.runSpeed);
  });

  test('a harder body runs slower', () => {
    const { before, after } = compare(strider, harder);
    expect(after.runSpeed).toBeLessThan(before.runSpeed);
  });

  test('a body with no legs still moves, but slower than one with legs', () => {
    expect(traits(ribbon).runSpeed).toBeGreaterThan(0);
    expect(traits(ribbon).runSpeed).toBeLessThan(traits(trundler).runSpeed);
  });

  test('without legs, a longer body slides faster', () => {
    const { before, after } = compare(ribbon, (d) => {
      for (const s of d.spine) s.length *= 1.3;
    });
    expect(after.runSpeed).toBeGreaterThan(before.runSpeed);
  });
});

describe('hardness, wet fur and sliding', () => {
  const hardLegs = (d: Design) => {
    for (const leg of partsOf(d, 'leg')) leg.hardness = 100;
  };
  const soaked = change(strider, (d) => {
    d.covering = { type: 'fur', thickness: 100 };
  });

  test.each([strider, trundler])('harder legs run slower, and push no harder', (design) => {
    const { before, after } = compare(design, hardLegs);
    expect(after.runSpeed).toBeLessThan(before.runSpeed);
    expect(after.climbSpeed).toBeLessThan(before.climbSpeed);
    expect(after.strengthKg).toBeLessThanOrEqual(before.strengthKg);
  });

  test('soaked fur makes a creature no stronger and its call no further', () => {
    const [dry, wet] = [traits(soaked), traits(soaked, { wetness: 1 })];
    expect(wet.strengthKg).toBeLessThanOrEqual(dry.strengthKg);
    expect(wet.strikeKg).toBeLessThanOrEqual(dry.strikeKg);
    expect(wet.callReach).toBeLessThanOrEqual(dry.callReach);
  });

  test.each<[string, (d: Design) => void]>([
    [
      'wider',
      (d) => {
        for (const s of d.spine) s.width *= 1.3;
      },
    ],
    [
      'harder',
      (d) => {
        for (const s of d.spine) s.hardness = 100;
      },
    ],
  ])('without legs, a %s body slides more slowly', (_, edit) => {
    const { before, after } = compare(ribbon, edit);
    expect(after.runSpeed).toBeLessThan(before.runSpeed);
  });
});

test('any body at all can run, swim, climb and turn', async () => {
  const where = fc.record({
    altitude: fc.double({ min: 0, max: 1, noNaN: true }),
    wetness: fc.double({ min: 0, max: 1, noNaN: true }),
    roughness: fc.double({ min: 0, max: 1, noNaN: true }),
  });
  await fc.assert(
    fc.asyncProperty(randomDesign, where, async (design, at) => {
      const { runSpeed, swimSpeed, climbSpeed, turnSpeed } = bodyTraits(design, at, tuning);
      expect(Math.min(runSpeed, swimSpeed, climbSpeed, turnSpeed)).toBeGreaterThan(0);
    }),
    randomRuns(2000),
  );
});

/** A hard spine and nothing that pushes: random bodies almost never draw this. */
test('the stiffest body with no tail or fins can still swim', () => {
  const stiff = change(withoutParts(trundler, 'tail', 'fin'), (d) => {
    for (const s of d.spine) s.hardness = 100;
  });
  expect(traits(stiff).swimSpeed).toBeGreaterThan(0);
});

const footed = (design: Design, style: 'paw' | 'toes' | 'hoof') =>
  change(design, (d) => {
    for (const foot of partsOf(d, 'foot')) foot.style = style;
  });
const kneed = (design: Design, knee: number) =>
  change(design, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.knee = knee;
  });

describe('feet', () => {
  const [hoof, paw, toes] = (['hoof', 'paw', 'toes'] as const).map((s) => footed(strider, s)) as [
    Design,
    Design,
    Design,
  ];

  test('hooves are fastest on firm ground, and lose that on rough ground', () => {
    expect(traits(hoof).runSpeed).toBeGreaterThan(traits(paw).runSpeed);
    expect(traits(hoof).runSpeed).toBeGreaterThan(traits(toes).runSpeed);
    const rough = { roughness: 1 };
    expect(traits(hoof, rough).runSpeed).toBeLessThan(traits(paw, rough).runSpeed);
  });

  test('paws grip better and are quieter', () => {
    expect(traits(paw).footing).toBeGreaterThan(traits(hoof).footing);
    expect(traits(paw).stepReach).toBeLessThan(traits(hoof).stepReach);
    expect(traits(paw).stepReach).toBeLessThan(traits(toes).stepReach);
  });

  test('toes climb best', () => {
    expect(traits(toes).climbSpeed).toBeGreaterThan(traits(hoof).climbSpeed);
    expect(traits(toes).climbSpeed).toBeGreaterThan(traits(paw).climbSpeed);
  });

  test('a heavier creature is heard from further', () => {
    const { before, after } = compare(strider, twiceAsLarge);
    expect(after.stepReach).toBeGreaterThan(before.stepReach);
  });
});

describe('knees', () => {
  test('a high knee jumps higher, and a low one stands more surely', () => {
    const [high, low] = [traits(kneed(strider, 30)), traits(kneed(strider, 70))];
    expect(high.jumpHeight).toBeGreaterThan(low.jumpHeight);
    expect(low.footing).toBeGreaterThan(high.footing);
  });

  test('thin legs jump lower', () => {
    const { before, after } = compare(strider, allLegs({ width: 60 }));
    expect(after.jumpHeight).toBeLessThan(before.jumpHeight);
  });

  test('longer legs jump higher, and a body without legs cannot jump', () => {
    const { before, after } = compare(strider, allLegs({ length: 1000 }));
    expect(after.jumpHeight).toBeGreaterThan(before.jumpHeight);
    expect(traits(ribbon).jumpHeight).toBe(0);
  });
});

test('horns reach further than teeth, so they strike first', () => {
  const hornless = traits(withoutParts(trundler, 'horn'));
  const horned = compare(trundler, (d) => {
    for (const horn of partsOf(d, 'horn')) horn.length = 400;
  }).after;
  expect(horned.reach).toBeCloseTo(0.4, 5);
  expect(horned.reach).toBeGreaterThan(hornless.reach);
  expect(traits(withoutParts(trundler, 'horn', 'teeth')).reach).toBe(0);
});

test('the longest claw reaches furthest when nothing else is longer', () => {
  const clawed = compare(strider, claws({ length: 140 })).after;
  expect(clawed.reach).toBeCloseTo(0.14, 5);
});

test('the longest tooth reaches furthest when nothing else is longer', () => {
  const toothed = compare(withoutParts(trundler, 'horn'), (d) => {
    for (const tooth of partsOf(d, 'teeth')) tooth.length = 70;
  }).after;
  expect(toothed.reach).toBeCloseTo(0.07, 5);
});

test('however odd the body and hard the ground, it still gets somewhere', async () => {
  const worst = { altitude: 1, wetness: 1, roughness: 1 };
  await fc.assert(
    fc.asyncProperty(randomDesign, async (design) => {
      const { runSpeed, swimSpeed } = bodyTraits(design, worst, tuning);
      expect(runSpeed).toBeGreaterThanOrEqual(tuning.bodyMovement.slowestPace);
      expect(swimSpeed).toBeGreaterThanOrEqual(tuning.bodyMovement.slowestPace);
    }),
    randomRuns(1000),
  );
});

describe('swimming', () => {
  test('the long swimmer is the best in water and the runner the best on land', () => {
    expect(traits(ribbon).swimSpeed).toBeGreaterThan(traits(strider).swimSpeed);
    expect(traits(strider).swimSpeed).toBeGreaterThan(traits(trundler).swimSpeed);
    expect(traits(strider).runSpeed).toBeGreaterThan(traits(ribbon).runSpeed);
  });

  test.each(['tail', 'fin'] as const)('losing its %s slows a swimmer', (type) => {
    expect(traits(withoutParts(ribbon, type)).swimSpeed).toBeLessThan(traits(ribbon).swimSpeed);
  });

  test('wet fur catches the water, and the thicker the more', () => {
    const inFur = (thickness: number) =>
      traits(change(ribbon, (d) => (d.covering = { type: 'fur', thickness }))).swimSpeed;
    const bare = traits(change(ribbon, (d) => (d.covering = { type: 'skin', thickness: 0 })));
    expect(inFur(50)).toBeLessThan(bare.swimSpeed);
    expect(inFur(100)).toBeLessThan(inFur(50));
  });

  test('a fin pushes better than the same size added to the tail', () => {
    const bigFin = compare(ribbon, (d) => {
      for (const fin of partsOf(d, 'fin')) fin.length += 100;
    }).after;
    const longTail = compare(ribbon, (d) => {
      for (const tail of partsOf(d, 'tail')) tail.length += (100 * 150) / 215;
    }).after;
    expect(bigFin.swimSpeed).toBeGreaterThan(longTail.swimSpeed);
  });

  test('a stiff body and a broad front are slower in water', () => {
    expect(compare(ribbon, harder).after.swimSpeed).toBeLessThan(traits(ribbon).swimSpeed);
    const broad = compare(ribbon, (d) => {
      for (const s of d.spine.slice(0, 1)) s.width = 500;
    });
    expect(broad.after.swimSpeed).toBeLessThan(broad.before.swimSpeed);
  });
});

describe('turning', () => {
  test('a harder body turns more slowly', () => {
    const { before, after } = compare(strider, harder);
    expect(after.turnSpeed).toBeLessThan(before.turnSpeed);
  });

  test('a shorter body turns faster', () => {
    const { before, after } = compare(strider, (d) => {
      for (const s of d.spine) s.length /= 2;
    });
    expect(after.turnSpeed).toBeGreaterThan(before.turnSpeed);
  });
});

describe('the number of legs', () => {
  const bipedal = withLegs(strider, 1);
  /** The same weight of legs, shared between three pairs. */
  const sixLegged = change(withLegs(strider, 3), (d) => {
    for (const leg of partsOf(d, 'leg')) leg.width /= Math.sqrt(3);
  });

  test('two thick legs and six thin ones can weigh the same', () => {
    expect(traits(sixLegged).weightKg).toBeCloseTo(traits(bipedal).weightKg, 8);
  });

  test('more legs are steadier on rough ground, climb better and are harder to knock back', () => {
    const [two, six] = [traits(bipedal), traits(sixLegged)];
    expect(six.climbSpeed).toBeGreaterThan(two.climbSpeed);
    expect(six.braceKg).toBeGreaterThan(two.braceKg);
    const rough = { roughness: 0.8 };
    expect(traits(sixLegged, rough).runSpeed).toBeGreaterThan(traits(bipedal, rough).runSpeed);
  });

  test('two legs turn faster, and are just as fast on firm ground', () => {
    const [two, six] = [traits(bipedal), traits(sixLegged)];
    expect(two.turnSpeed).toBeGreaterThan(six.turnSpeed);
    expect(two.runSpeed).toBeCloseTo(six.runSpeed, 8);
  });

  test('every extra pair of legs of the same size adds weight', () => {
    expect(traits(withLegs(strider, 3)).weightKg).toBeGreaterThan(traits(bipedal).weightKg);
  });

  test('rough ground slows everyone', () => {
    for (const design of [bipedal, sixLegged, ribbon])
      expect(traits(design, { roughness: 1 }).runSpeed).toBeLessThan(traits(design).runSpeed);
  });
});

describe('claws, teeth and horns', () => {
  const clawless = traits(withoutParts(strider, 'claws'));
  const toothless = traits(withoutParts(strider, 'teeth'));

  test('claws climb and dig better but slow running feet', () => {
    const clawed = traits(strider);
    expect(clawed.climbSpeed).toBeGreaterThan(clawless.climbSpeed);
    expect(clawed.digSpeed).toBeGreaterThan(clawless.digSpeed);
    expect(clawed.runSpeed).toBeLessThan(clawless.runSpeed);
  });

  test('longer and sharper claws grip better, and longer ones slow running more', () => {
    const long = compare(strider, claws({ length: 100 }));
    expect(long.after.climbSpeed).toBeGreaterThan(long.before.climbSpeed);
    expect(long.after.runSpeed).toBeLessThan(long.before.runSpeed);
    const sharp = compare(strider, claws({ sharpness: 100 }));
    expect(sharp.after.climbSpeed).toBeGreaterThan(sharp.before.climbSpeed);
    expect(sharp.after.digSpeed).toBeGreaterThan(sharp.before.digSpeed);
  });

  test('teeth help with digging but not with climbing', () => {
    expect(traits(strider).digSpeed).toBeGreaterThan(toothless.digSpeed);
    expect(traits(strider).climbSpeed).toBeCloseTo(toothless.climbSpeed, 2);
  });

  test('a harder or sharper horn strikes harder', () => {
    const horn = (edit: { hardness?: number; sharpness?: number }) =>
      compare(trundler, (d) => {
        d.parts = d.parts.filter(({ type }) => type !== 'teeth');
        for (const part of partsOf(d, 'horn')) Object.assign(part, edit);
      }).after.strikeKg;
    expect(horn({ hardness: 100 })).toBeGreaterThan(horn({ hardness: 50 }));
    expect(horn({ sharpness: 100 })).toBeGreaterThan(horn({ sharpness: 0 }));
    expect(horn({ sharpness: 0 })).toBeGreaterThan(0);
  });

  test.each(['horn', 'teeth', 'claws'] as const)('longer %s strike harder', (type) => {
    const armed = (length: number) => {
      const horn = partsOf(trundler, 'horn')[0];
      const weapon = { ...horn, type, length, hardness: 100, sharpness: 100 } as Part;
      return change(trundler, (d) => {
        d.parts = [...d.parts.filter((p) => !['horn', 'teeth', 'claws'].includes(p.type)), weapon];
      });
    };
    expect(traits(armed(PARTS[type].length.max)).strikeKg).toBeGreaterThan(
      2 * traits(armed(PARTS[type].length.min)).strikeKg,
    );
  });

  test('only the best weapon counts, and a body without one cannot strike', () => {
    const { before, after } = compare(trundler, (d) => {
      for (const tooth of partsOf(d, 'teeth')) Object.assign(tooth, { sharpness: 0, hardness: 0 });
    });
    const hornOnly = traits(withoutParts(trundler, 'teeth'));
    expect(after.strikeKg).toBeCloseTo(hornOnly.strikeKg, 2);
    expect(before.strikeKg).toBeGreaterThan(after.strikeKg);
    expect(traits(withoutParts(trundler, 'teeth', 'horn')).strikeKg).toBe(0);
  });
});

describe('strength', () => {
  test('a bigger body is stronger, but weaker for its weight', () => {
    const { before, after } = compare(strider, twiceAsLarge);
    expect(after.strengthKg).toBeGreaterThan(before.strengthKg);
    expect(after.strengthKg / after.weightKg).toBeLessThan(before.strengthKg / before.weightKg);
  });

  test('thicker legs push harder, and no legs push least', () => {
    expect(compare(strider, allLegs({ width: 60 })).after.strengthKg).toBeLessThan(
      traits(strider).strengthKg,
    );
    const legless = traits(withoutParts(strider, 'leg', 'foot', 'claws'));
    expect(legless.strengthKg).toBeLessThan(
      compare(strider, allLegs({ width: 60 })).after.strengthKg,
    );
  });

  test('climbing suits light bodies and digging suits strong ones', () => {
    const { before, after } = compare(strider, twiceAsLarge);
    expect(after.climbSpeed).toBeLessThan(before.climbSpeed);
    expect(after.digSpeed).toBeGreaterThan(before.digSpeed);
  });
});

describe('breath', () => {
  const organs = (edit: Partial<Design['organs']>) => (d: Design) => {
    Object.assign(d.organs, edit);
  };

  test.each(['heart', 'lungs'] as const)('a bigger %s sprints longer on land', (organ) => {
    const { before, after } = compare(strider, organs({ [organ]: 95 }));
    expect(after.sprintSecondsOnLand).toBeGreaterThan(before.sprintSecondsOnLand);
  });

  test.each(['heart', 'gills'] as const)('a bigger %s sprints longer in water', (organ) => {
    const { before, after } = compare(ribbon, organs({ [organ]: 95 }));
    expect(after.sprintSecondsInWater).toBeGreaterThan(before.sprintSecondsInWater);
  });

  test('a heavier body with the same organs tires sooner', () => {
    const { before, after } = compare(strider, twiceAsLarge);
    expect(after.sprintSecondsOnLand).toBeLessThan(before.sprintSecondsOnLand);
  });

  test('gills breathe in water and lungs do not', () => {
    expect(traits(ribbon).breathInWater).toBe(1);
    expect(traits(strider).breathInWater).toBe(0);
  });

  test('gills alone leave a creature gasping and slow on land, and enough lungs fix it', () => {
    const { before, after } = compare(ribbon, organs({ lungs: 0 }));
    expect(before.breathOnLand).toBe(1);
    expect(after.breathOnLand).toBeGreaterThan(0);
    expect(after.breathOnLand).toBeLessThan(1);
    expect(after.runSpeed).toBeLessThan(before.runSpeed);
    expect(after.swimSpeed).toBe(before.swimSpeed);
  });

  test('thin air on the ridge shortens sprints, and big lungs make up for it', () => {
    const ridge = { altitude: 1 };
    expect(traits(strider, ridge).sprintSecondsOnLand).toBeLessThan(
      traits(strider).sprintSecondsOnLand,
    );
    const small = organs({ lungs: 25 });
    expect(compare(strider, small).after.breathOnLand).toBe(1);
    expect(compare(strider, small, ridge).after.breathOnLand).toBeLessThan(1);
    expect(traits(strider, ridge).breathOnLand).toBe(1);
  });

  test('a crowded chest leaves the lungs less room, and breath comes shorter', () => {
    const roomy = organs({ heart: 40, lungs: 45, stomach: 40 });
    const crowded = organs({ heart: 100, lungs: 45, stomach: 100 });
    const ridge = { altitude: 1 };
    expect(compare(strider, roomy, ridge).after.breathOnLand).toBe(1);
    expect(compare(strider, crowded, ridge).after.breathOnLand).toBeLessThan(1);
  });

  test('thin air does not matter under water', () => {
    const { sprintSecondsInWater, breathInWater } = traits(ribbon, { altitude: 1 });
    expect({ sprintSecondsInWater, breathInWater }).toEqual({
      sprintSecondsInWater: traits(ribbon).sprintSecondsInWater,
      breathInWater: 1,
    });
  });

  test.each<[keyof BodyTraits, string]>([
    ['diveSeconds', 'hold a breath longer'],
    ['callReach', 'call further'],
  ])('bigger lungs improve %s: they %s', (trait) => {
    const { before, after } = compare(strider, organs({ lungs: 95 }));
    expect(after[trait]).toBeGreaterThan(before[trait]);
  });

  test('a bigger creature calls further', () => {
    const { before, after } = compare(strider, twiceAsLarge);
    expect(after.callReach).toBeGreaterThan(before.callReach);
  });

  test('without lungs a creature can still dive briefly, but makes no call', () => {
    const { after } = compare(ribbon, organs({ lungs: 0 }));
    expect(after.diveSeconds).toBe(tuning.breath.shortestDive);
    expect(after.callReach).toBe(0);
  });
});

/**
 * A plain body one metre long and 20 cm wide and high, with one pair of legs one metre long. The numbers here are not
 * the game's: they are round, so that each answer can be worked out by hand, and changing the game breaks nothing.
 */
describe('a plain body worked out by hand', () => {
  const plain: Design = {
    ...ribbon,
    covering: { type: 'skin', thickness: 0 },
    spine: [
      { length: 500, width: 200, depth: 100, bend: 0, hardness: 0 },
      { length: 500, width: 200, depth: 100, bend: 0, hardness: 0 },
    ],
    parts: partsOf(strider, 'leg').map((leg) => ({
      ...leg,
      length: 1000,
      width: 200,
      hardness: 0,
      knee: 50,
    })),
    organs: { ...ribbon.organs, heart: 100, lungs: 25, gills: 10 },
  };
  const legless = withoutParts(plain, 'leg');
  const simple: BodyTuning = {
    organs: { chestRoom: 400 },
    body: {
      fleshKgPerLitre: 1,
      hardKgPerLitre: 3,
      taperedShare: 0.5,
      thinShare: 0.1,
      soakedFurWeight: 0.5,
      skinWeight: 0.2,
      scaleWeight: 0.4,
    },
    bodyMovement: {
      strideSpeed: 2,
      slitherSpeed: 0.5,
      goodLegShare: 0.5,
      clawDrag: 0.5,
      stiffRunLoss: 0.5,
      swimSpeed: 1,
      finPush: 2,
      furDrag: 0.5,
      bodyPush: 0.2,
      turnSpeed: 200,
      stiffTurnLoss: 0.5,
      climbSpeed: 1,
      digSpeed: 1,
      clawGrip: 1,
      teethDig: 1,
      bluntGrip: 0.25,
      strength: 10,
      leglessStrength: 0.5,
      bluntStrike: 0.2,
      steadyLegs: 2,
      leglessFooting: 0.25,
      climbFooting: 2,
      fewLegsTurn: 0.5,
      brace: 3,
      hardLegLoss: 0.5,
      slitherSlim: 0,
      leastBend: 0.25,
      slowestPace: 0.1,
      hoofSpeed: 0.5,
      pawGrip: 0.5,
      toeClimb: 0.5,
      kneeJump: 0.5,
      kneeSteady: 0.5,
      jump: 0.5,
      stepReach: 10,
      pawHush: 0.5,
    },
    breath: {
      restNeed: 20,
      gillsOnLand: 0.5,
      thinAirLoss: 0.5,
      shortestSprint: 5,
      sprintFromBreath: 60,
      heavySprintLoss: 0,
      shortestDive: 10,
      diveFromLungs: 40,
      callReach: 100,
    },
  };
  const at = (design: Design, where: Partial<Conditions> = {}) =>
    bodyTraits(design, { ...ordinary, ...where }, simple);
  /** One metre of body, 20 cm across: pi x 10 cm x 10 cm x 100 cm is 31.4 litres. */
  const bodyKg = 31.4159;

  test('weighs its body and two half-filled legs, and three times as much when hard', () => {
    expect(at(legless).weightKg).toBeCloseTo(bodyKg, 3);
    expect(at(plain).weightKg).toBeCloseTo(2 * bodyKg, 3);
    const hard = change(plain, (d) => {
      for (const piece of [...d.spine, ...d.parts]) piece.hardness = 100;
    });
    expect(at(hard).weightKg).toBeCloseTo(6 * bodyKg, 3);
  });

  test.each<[PartType, number]>([
    ['tail', 0.5],
    ['horn', 0.5],
    ['teeth', 0.5],
    ['claws', 0.5],
    ['fin', 0.1],
    ['ear', 0.1],
    ['mouth', 1],
  ])('a %s as large as the body adds %d of its weight', (type, share) => {
    const part = { ...partsOf(plain, 'leg')[0], type, mirrored: false, length: 1000 } as Part;
    const { weightKg } = at({ ...legless, parts: [part] });
    expect(weightKg).toBeCloseTo((1 + share) * bodyKg, 3);
  });

  test.each([
    ['skin', 1.1],
    ['scales', 1.2],
    ['fur', 1],
  ] as const)('half-thick %s, dry, multiplies its weight by %d', (type, share) => {
    const covered: Design = { ...plain, covering: { type, thickness: 50 } };
    expect(at(covered).weightKg).toBeCloseTo(share * 2 * bodyKg, 3);
    expect(at(covered).dryWeightKg).toBeCloseTo(share * 2 * bodyKg, 3);
  });

  test('its legs carry a heavy covering more slowly', () => {
    const covered: Design = { ...plain, covering: { type: 'skin', thickness: 50 } };
    expect(at(covered).runSpeed / at(plain).runSpeed).toBeCloseTo(Math.sqrt(1 / 1.1), 5);
  });

  test('half-thick fur, soaked, adds a quarter to its weight', () => {
    const furry: Design = { ...plain, covering: { type: 'fur', thickness: 50 } };
    expect(at(furry, { wetness: 1 }).weightKg).toBeCloseTo(2.5 * bodyKg, 3);
  });

  test('runs at 2 times the square root of 9.8, and slides at half that root without legs', () => {
    expect(at(plain).runSpeed).toBeCloseTo(6.261, 3);
    expect(at(legless).runSpeed).toBeCloseTo(1.565, 3);
  });

  test('the hardest body and legs run at a quarter of the speed, and push no harder', () => {
    const stiff = change(plain, (d) => {
      for (const s of d.spine) s.hardness = 100;
      for (const leg of partsOf(d, 'leg')) leg.hardness = 100;
    });
    // Its legs are a sixth of its weight now and still a half of its bulk, so they lose no strength.
    expect(at(stiff).runSpeed / at(plain).runSpeed).toBeCloseTo(0.25, 5);
    expect(at(stiff).strengthKg).toBeCloseTo(at(plain).strengthKg, 5);
  });

  test('sliding, a body gains or loses by its length for the cube root of its weight', () => {
    const slim = { ...simple, bodyMovement: { ...simple.bodyMovement, slitherSlim: 1 } };
    const slide = bodyTraits(legless, ordinary, slim).runSpeed;
    expect(slide).toBeCloseTo(1.565 / Math.cbrt(bodyKg), 3);
  });

  test('the hardest body swims with a quarter of its wriggle', () => {
    const stiff = change(legless, (d) => {
      for (const s of d.spine) s.hardness = 100;
    });
    expect(at(stiff).swimSpeed / at(legless).swimSpeed).toBeCloseTo(0.5, 5);
  });

  test('with two pairs of legs, runs on their average length', () => {
    const uneven = change(plain, (d) => {
      const [leg] = partsOf(d, 'leg');
      if (leg) d.parts.push({ ...leg, id: 99, length: 500 });
    });
    expect(at(uneven).runSpeed).toBeCloseTo(2 * Math.sqrt(9.8 * 0.75), 3);
  });

  test('swims by its bending side, 0.2 square metres against a front of 0.04', () => {
    expect(at({ ...legless, organs: { ...legless.organs, gills: 100 } }).swimSpeed).toBeCloseTo(
      1,
      5,
    );
  });

  test('a flat body meets less water', () => {
    const flat = change(legless, (d) => {
      for (const s of d.spine) s.depth = 50;
    });
    expect(at(flat).swimSpeed / at(legless).swimSpeed).toBeCloseTo(Math.SQRT2, 5);
  });

  test('the thickest fur takes its share of swimming speed, and scales take none', () => {
    const covered = (type: 'fur' | 'scales', thickness: number) =>
      at(change(legless, (d) => (d.covering = { type, thickness }))).swimSpeed;
    expect(covered('fur', 100) / covered('fur', 0)).toBeCloseTo(0.5, 5);
    expect(covered('fur', 50) / covered('fur', 0)).toBeCloseTo(0.75, 5);
    expect(covered('scales', 100) / covered('scales', 0)).toBeCloseTo(1, 5);
  });

  describe('fins', () => {
    const fin = { ...partsOf(ribbon, 'fin')[0], on: 'spine', id: 50 } as Part;
    /** How much pushing area parts add to a body that already swims. */
    const push = (...parts: Part[]) =>
      at({ ...plain, parts }).swimSpeed ** 2 - at(legless).swimSpeed ** 2;

    test('one on each side pushes twice as much as one alone', () => {
      expect(push({ ...fin, mirrored: true })).toBeCloseTo(2 * push(fin), 5);
    });

    test('one on a pair of legs counts on both', () => {
      const legs = partsOf(plain, 'leg');
      const onLegs = { ...fin, on: legs[0]?.id ?? 0 };
      expect(push(...legs, onLegs) - push(...legs)).toBeCloseTo(2 * push(fin), 5);
    });

    test('one twice as wide pushes twice as much', () => {
      expect(push({ ...fin, width: fin.width * 2 })).toBeCloseTo(2 * push(fin), 5);
    });
  });

  test('two legs give half of perfect footing, six give three quarters, a belly a quarter', () => {
    expect(at(plain).footing).toBeCloseTo(0.5, 5);
    expect(at(withLegs(plain, 3)).footing).toBeCloseTo(0.75, 5);
    expect(at(legless).footing).toBeCloseTo(0.25, 5);
  });

  test('braces with its footing, three times its weight at best', () => {
    expect(at(plain).braceKg).toBeCloseTo(3 * 0.5 * 2 * bodyKg, 2);
  });

  test('on the roughest ground it keeps the share of speed its footing gives', () => {
    const share = (design: Design, roughness: number) =>
      at(design, { roughness }).runSpeed / at(design).runSpeed;
    expect(share(plain, 1)).toBeCloseTo(0.5, 5);
    expect(share(plain, 0.5)).toBeCloseTo(0.75, 5);
    expect(share(legless, 1)).toBeCloseTo(0.25, 5);
  });

  test('two legs turn half as fast again as none, and six legs a sixth faster', () => {
    expect(at(plain).turnSpeed / at(legless).turnSpeed).toBeCloseTo(1.5, 5);
    expect(at(withLegs(plain, 3)).turnSpeed / at(legless).turnSpeed).toBeCloseTo(1 + 0.5 / 3, 5);
  });

  test('hardness is averaged by length when it turns', () => {
    const halfHard = change(plain, (d) => {
      Object.assign(d.spine[0] ?? {}, { length: 750, hardness: 100 });
      Object.assign(d.spine[1] ?? {}, { length: 250 });
    });
    expect(at(plain).turnSpeed).toBeCloseTo(300, 5);
    expect(at(halfHard).turnSpeed).toBeCloseTo(300 * (1 - 0.5 * 0.75), 5);
  });

  test('pushes ten times its weight to the two thirds, and half that without legs', () => {
    expect(at(plain).strengthKg).toBeCloseTo(10 * (2 * bodyKg) ** (2 / 3), 2);
    expect(at(legless).strengthKg).toBeCloseTo(5 * bodyKg ** (2 / 3), 2);
  });

  test('its muscle is its bulk as soft flesh: twice as heavy a flesh pushes by twice the weight', () => {
    const dense = { ...simple, body: { ...simple.body, fleshKgPerLitre: 2 } };
    const { strengthKg } = bodyTraits(legless, ordinary, dense);
    expect(strengthKg).toBeCloseTo(5 * (2 * bodyKg) ** (2 / 3), 2);
  });

  test('climbs by strength for its weight, doubled by its footing, and digs by strength', () => {
    const { climbSpeed, digSpeed, strengthKg, weightKg } = at(plain);
    expect(climbSpeed).toBeCloseTo((2 * strengthKg) / weightKg, 5);
    expect(digSpeed).toBeCloseTo(Math.sqrt(strengthKg / 10), 5);
  });

  const shod = (style: 'paw' | 'toes' | 'hoof', legs: Design = plain): Design => {
    const foot = { ...partsOf(trundler, 'foot')[0], style, length: 30, width: 0 } as Part;
    const [leg] = partsOf(legs, 'leg');
    return { ...legs, parts: [...legs.parts, { ...foot, id: 60, on: leg?.id ?? 0 } as Part] };
  };

  test('hooves add half to its speed on firm ground, and half that on middling ground', () => {
    const share = (roughness: number) =>
      at(shod('hoof'), { roughness }).runSpeed / at(plain, { roughness }).runSpeed;
    expect(share(0)).toBeCloseTo(1.5, 5);
    expect(share(0.5)).toBeCloseTo(1.25, 5);
  });

  test('paws close half the gap to perfect footing, and halve the noise of its steps', () => {
    expect(at(shod('paw')).footing).toBeCloseTo(0.75, 5);
    expect(at(shod('paw')).stepReach / at(plain).stepReach).toBeCloseTo(0.5, 5);
    expect(at(plain).stepReach).toBeCloseTo(10 * Math.cbrt(2 * bodyKg), 2);
  });

  test('toes climb half as fast again', () => {
    expect(at(shod('toes')).climbSpeed / at(plain).climbSpeed).toBeCloseTo(1.5, 5);
  });

  test('feet on one of two pairs of legs count for half', () => {
    const fourLegs = withLegs(plain, 2);
    expect(at(shod('toes', fourLegs)).climbSpeed / at(fourLegs).climbSpeed).toBeCloseTo(1.25, 5);
  });

  test('a knee half way jumps half a leg, a high knee half as much again', () => {
    expect(at(plain).jumpHeight).toBeCloseTo(0.5, 5);
    expect(at(kneed(plain, 30)).jumpHeight).toBeCloseTo(0.75, 5);
    expect(at(kneed(plain, 70)).jumpHeight).toBeCloseTo(0.25, 5);
    expect(at(kneed(plain, 70)).footing).toBeCloseTo(0.75, 5);
    expect(at(kneed(plain, 30)).footing).toBeCloseTo(0.25, 5);
  });

  test('on six legs, a low knee closes half the gap left, and a high one halves what there is', () => {
    const sixLegs = withLegs(plain, 3);
    expect(at(kneed(sixLegs, 70)).footing).toBeCloseTo(0.875, 5);
    expect(at(kneed(sixLegs, 30)).footing).toBeCloseTo(0.375, 5);
  });

  test('never runs slower than the slowest useful pace', () => {
    const slow = { ...simple, bodyMovement: { ...simple.bodyMovement, slowestPace: 4 } };
    expect(bodyTraits(legless, ordinary, slow).runSpeed).toBe(4);
    expect(bodyTraits(legless, ordinary, slow).swimSpeed).toBe(4);
  });

  test('the longest, sharpest claws and teeth double climbing and triple digging', () => {
    const armed = change(plain, (d) => {
      const tools = [...partsOf(strider, 'claws'), ...partsOf(strider, 'teeth')];
      for (const tool of tools)
        d.parts.push({
          ...tool,
          on: 'spine',
          width: 0,
          length: PARTS[tool.type].length.max,
          sharpness: 100,
        });
    });
    expect(at(armed).climbSpeed / at(plain).climbSpeed).toBeCloseTo(2, 5);
    expect(at(armed).digSpeed / at(plain).digSpeed).toBeCloseTo(3, 5);
    expect(at(armed).runSpeed / at(plain).runSpeed).toBeCloseTo(0.5, 5);
  });

  test('the longest claws, completely blunt, add a quarter to climbing', () => {
    const claw = { ...partsOf(strider, 'claws')[0], on: 'spine', width: 0, sharpness: 0 } as Part;
    const blunt = {
      ...plain,
      parts: [...plain.parts, { ...claw, length: PARTS.claws.length.max }],
    };
    expect(at(blunt).climbSpeed / at(plain).climbSpeed).toBeCloseTo(1.25, 5);
  });

  test.each(['claws', 'teeth', 'horn'] as const)(
    'the longest %s, half hard and half sharp, strike with 0.3 of its strength',
    (type) => {
      const horn = partsOf(trundler, 'horn')[0];
      const size = { width: 0, length: PARTS[type].length.max };
      const weapon = { ...horn, ...size, type, hardness: 50, sharpness: 50 } as Part;
      const { strikeKg, strengthKg } = at({ ...legless, parts: [weapon] });
      expect(strikeKg / strengthKg).toBeCloseTo(0.3, 5);
    },
  );

  test('breathes with lungs of 25 and gills of 10, which count half on land', () => {
    const { breathOnLand, breathInWater } = at(plain, { altitude: 1 });
    expect(breathOnLand).toBeCloseTo(0.75, 5);
    expect(breathInWater).toBeCloseTo(0.5, 5);
  });

  test('sprints 5 seconds and more for its oxygen, dives 20 and calls by its size', () => {
    const lungsOnly = { ...plain, organs: { ...plain.organs, gills: 0 } };
    const traits = at(lungsOnly);
    expect(traits.sprintSecondsOnLand).toBeCloseTo(5 + 60 * 0.5, 5);
    expect(traits.sprintSecondsInWater).toBeCloseTo(5, 5);
    expect(traits.diveSeconds).toBeCloseTo(20, 5);
    expect(traits.callReach).toBeCloseTo(25 * Math.cbrt(2 * bodyKg), 2);
  });

  test('swims as well as its better breath allows', () => {
    const gasping = { ...legless, organs: { ...legless.organs, lungs: 0, gills: 10 } };
    const breathing = { ...legless, organs: { ...legless.organs, lungs: 0, gills: 20 } };
    expect(at(gasping).swimSpeed / at(breathing).swimSpeed).toBeCloseTo(0.5, 5);
  });
});
