import { describe, expect, test } from 'vitest';
import { ribbon, strider, trundler } from '../design/examples.ts';
import type { Design } from '../design/format.ts';
import { change, partsOf, tuning, withoutParts } from '../testing/bodies.ts';
import { type BodyTraits, bodyTraits, type Conditions } from './body.ts';

const ordinary: Conditions = { altitude: 0, wetness: 0 };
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

describe('swimming', () => {
  test('the long swimmer is the best in water and the runner the best on land', () => {
    expect(traits(ribbon).swimSpeed).toBeGreaterThan(traits(strider).swimSpeed);
    expect(traits(strider).swimSpeed).toBeGreaterThan(traits(trundler).swimSpeed);
    expect(traits(strider).runSpeed).toBeGreaterThan(traits(ribbon).runSpeed);
  });

  test.each(['tail', 'fin'] as const)('losing its %s slows a swimmer', (type) => {
    expect(traits(withoutParts(ribbon, type)).swimSpeed).toBeLessThan(traits(ribbon).swimSpeed);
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
