import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { ribbon, strider, trundler } from './examples.ts';
import type { Design, PartOf, PartType } from './format.ts';
import { randomDesign } from './random-designs.ts';
import { loadDesign, saveDesign } from './save.ts';

/** A copy of a design with one thing about it altered, as saved text. */
function altered(design: Design, alter: (draft: Design) => void): string {
  const draft: Design = JSON.parse(JSON.stringify(design));
  alter(draft);
  return JSON.stringify(draft);
}

function first<T extends PartType>(design: Design, type: T): PartOf<T> {
  return design.parts.find((part) => part.type === type) as PartOf<T>;
}

/** The same thing written to a field the types do not know about. */
const loosely = (value: unknown) => value as Record<string, unknown>;

function problemsWith(text: string): string[] {
  const loaded = loadDesign(text);
  return loaded.ok ? [] : loaded.problems.map(({ at, why }) => `${at}: ${why}`);
}

describe('saving a design', () => {
  test.each(Object.entries({ strider, trundler, ribbon }))('%s comes back unchanged', (_, d) => {
    expect(loadDesign(saveDesign(d))).toEqual({ ok: true, design: d });
  });

  test('any valid design comes back unchanged', async () => {
    await fc.assert(
      fc.property(randomDesign, (design) => {
        expect(loadDesign(saveDesign(design))).toEqual({ ok: true, design });
      }),
      { numRuns: 500 },
    );
  });
});

describe('junk sent as a design', () => {
  /** Either refused with a reason, or a design that is truly valid and saves to itself. */
  function expectRefusedOrValid(text: string) {
    const loaded = loadDesign(text);
    if (loaded.ok) {
      expect(loadDesign(saveDesign(loaded.design))).toEqual(loaded);
      expect(JSON.parse(text)).toEqual(loaded.design);
    } else {
      expect(loaded.problems.length).toBeGreaterThan(0);
    }
  }

  test('text of any kind never crashes the reader', async () => {
    await fc.assert(fc.property(fc.oneof(fc.string(), fc.json()), expectRefusedOrValid));
  });

  test('a real design with one thing swapped for junk never crashes the reader', async () => {
    const spots = (value: unknown): [Record<string, unknown>, string][] =>
      typeof value === 'object' && value !== null
        ? Object.keys(value).flatMap((key) => {
            const holder = value as Record<string, unknown>;
            return [[holder, key] as [Record<string, unknown>, string], ...spots(holder[key])];
          })
        : [];
    await fc.assert(
      fc.property(randomDesign, fc.nat(), fc.jsonValue(), (design, pick, junk) => {
        const draft = JSON.parse(JSON.stringify(design));
        const places = spots(draft);
        const [holder, key] = places[pick % places.length] as [Record<string, unknown>, string];
        holder[key] = junk;
        expectRefusedOrValid(JSON.stringify(draft));
      }),
      { numRuns: 1000 },
    );
  });

  test('a design padded past the size limit is refused, though its content is fine', () => {
    const text = saveDesign(strider);
    expect(loadDesign(text.padEnd(16_384)).ok).toBe(true);
    expect(problemsWith(text.padEnd(16_385))).toEqual([': too-big']);
  });

  test.each<[string, string, string]>([
    ['text that is not JSON', '{"version":1', ': not-readable'],
    ['a list', '[]', ': wrong-kind'],
    ['nothing', 'null', ': wrong-kind'],
    [
      'a design from a newer game',
      altered(strider, (d) => {
        loosely(d).version = 2;
      }),
      'version: unknown-version',
    ],
    [
      'a design with a field nobody asked for',
      altered(strider, (d) => {
        loosely(d).strength = 999;
      }),
      'strength: unknown-field',
    ],
    [
      'a part with a field nobody asked for',
      altered(strider, (d) => {
        loosely(d.parts[0]).damage = 999;
      }),
      'parts.0.damage: unknown-field',
    ],
    [
      'a field that belongs to another part type',
      altered(strider, (d) => {
        loosely(first(d, 'head')).knee = 50;
      }),
      'parts.0.knee: unknown-field',
    ],
    [
      'a missing field',
      altered(strider, (d) => {
        delete loosely(d.organs).heart;
      }),
      'organs.heart: missing',
    ],
    [
      'a number written as text',
      altered(strider, (d) => {
        loosely(d.organs).heart = '60';
      }),
      'organs.heart: wrong-kind',
    ],
    [
      'a fraction',
      altered(strider, (d) => {
        d.organs.heart = 60.5;
      }),
      'organs.heart: not-whole',
    ],
    [
      'a part type that does not exist',
      altered(strider, (d) => {
        loosely(d.parts[0]).type = 'wing';
      }),
      'parts.0.type: unknown-choice',
    ],
    [
      'a part type borrowed from the language itself',
      altered(strider, (d) => {
        loosely(d.parts[0]).type = 'constructor';
      }),
      'parts.0.type: unknown-choice',
    ],
    [
      'a diet that does not exist',
      altered(strider, (d) => {
        loosely(d.organs).diet = 'metal';
      }),
      'organs.diet: unknown-choice',
    ],
    [
      'a color that is not a color',
      altered(strider, (d) => {
        d.color.base = 'url(x)';
      }),
      'color.base: not-a-color',
    ],
  ])('%s is refused with the reason', (_, text, problem) => {
    expect(problemsWith(text)).toEqual([problem]);
  });

  test('every separate problem is reported, not only the first', () => {
    const text = altered(strider, (d) => {
      d.organs.heart = 101;
      d.color.patternSize = -1;
    });
    expect(problemsWith(text)).toEqual(['organs.heart: too-big', 'color.patternSize: too-small']);
  });
});

describe('how parts are attached', () => {
  test.each<[string, string, string]>([
    [
      'a part on a parent that is not there',
      altered(strider, (d) => {
        first(d, 'foot').on = 99;
      }),
      'parts.6.on: no-such-part',
    ],
    [
      'claws on an eye',
      altered(strider, (d) => {
        first(d, 'claws').on = 13;
      }),
      'parts.7.on: wrong-place',
    ],
    [
      'a part attached to itself',
      altered(trundler, (d) => {
        first(d, 'horn').on = 3;
      }),
      'parts.5.on: wrong-place',
    ],
    [
      'two parts with one id',
      altered(strider, (d) => {
        first(d, 'tail').id = 5;
      }),
      'parts.7.id: repeated-id',
    ],
    [
      'two feet on one leg',
      altered(trundler, (d) => {
        d.parts[d.parts.length - 1] = { ...first(d, 'foot'), id: 9 };
      }),
      'parts.11.on: too-many',
    ],
    [
      'a single leg without its twin',
      altered(strider, (d) => {
        first(d, 'leg').mirrored = false;
      }),
      'parts.5.mirrored: needs-twin',
    ],
    [
      'a foot with a twin on the same leg',
      altered(strider, (d) => {
        first(d, 'foot').around = 90;
        first(d, 'foot').mirrored = true;
      }),
      'parts.6.mirrored: no-twin',
    ],
    [
      'a mirrored part on the middle line, where its twin would overlap it',
      altered(trundler, (d) => {
        first(d, 'horn').mirrored = true;
      }),
      'parts.5.around: too-near-middle',
    ],
    [
      'a mirrored part placed on the left, where its twin belongs',
      altered(trundler, (d) => {
        first(d, 'ear').around = -45;
      }),
      'parts.4.around: too-near-middle',
    ],
    ['no mouth', altered(strider, (d) => removeParts(d, 'teeth', 'mouth')), 'parts: needs-mouth'],
    ['no eyes', altered(strider, (d) => removeParts(d, 'eye')), 'parts: needs-eye'],
  ])('%s is refused', (_, text, problem) => {
    expect(problemsWith(text)).toEqual([problem]);
  });

  test('two parts attached in a loop are refused', () => {
    const text = altered(trundler, (d) => {
      first(d, 'horn').on = 2;
      first(d, 'ear').on = 3;
    });
    expect(problemsWith(text)).toEqual(['parts.4.on: wrong-place', 'parts.5.on: wrong-place']);
  });

  function removeParts(design: Design, ...types: PartType[]) {
    design.parts = design.parts.filter((part) => !types.includes(part.type));
  }
});

describe('the limits that keep a body buildable', () => {
  const eyes = (d: Design, pairs: number) => {
    const eye = first(d, 'eye');
    d.parts = d.parts.filter((part) => part.type !== 'eye');
    for (let i = 0; i < pairs; i++) d.parts.push({ ...eye, id: 100 + i });
  };
  const legs = (d: Design, pairs: number) => {
    const leg = first(d, 'leg');
    d.parts = d.parts.filter((part) => part.type !== 'leg' && part.type !== 'foot');
    for (let i = 0; i < pairs; i++) d.parts.push({ ...leg, id: 100 + i, along: i * 24 });
  };
  const evenSpine = (d: Design, count: number, length: number) => {
    const middle = { length, width: 200, depth: 100, bend: 0, hardness: 30 };
    d.spine = Array.from({ length: count }, () => ({ ...middle }));
  };

  // Each row: what is limited, a base design, how to set it, the last value allowed, the first refused, the reason.
  // biome-ignore format: one limit per line reads as a table
  const rows: [string, Design, (d: Design, value: number) => void, number, number, string][] = [
    ['shortest segment', strider, (d, v) => { segment(d, 3).length = v; segment(d, 3).bend = 0; }, 40, 39, 'spine.3.length: too-small'],
    ['longest segment', strider, (d, v) => { segment(d, 1).length = v; }, 600, 601, 'spine.1.length: too-big'],
    ['narrowest segment', strider, (d, v) => { segment(d, 4).width = v; }, 60, 59, 'spine.4.width: too-small'],
    ['widest segment', ribbon, (d, v) => { for (const s of d.spine) { s.width = 899; s.bend = 0; } segment(d, 0).width = v; }, 900, 901, 'spine.0.width: too-big'],
    ['flattest segment', strider, (d, v) => { segment(d, 1).depth = v; }, 60, 59, 'spine.1.depth: too-small'],
    ['tallest segment', strider, (d, v) => { segment(d, 1).depth = v; }, 150, 151, 'spine.1.depth: too-big'],
    ['sharpest upward bend', strider, (d, v) => { segment(d, 3).bend = v; }, 45, 46, 'spine.3.bend: too-big'],
    ['sharpest downward bend', strider, (d, v) => { segment(d, 3).bend = v; }, -45, -46, 'spine.3.bend: too-small'],
    ['bend of a segment too thick to fold', strider, (d, v) => { segment(d, 0).bend = v; }, 15, 16, 'spine.0.bend: too-thick-to-bend'],
    ['downward bend of a segment too thick to fold', strider, (d, v) => { segment(d, 0).bend = v; }, -15, -16, 'spine.0.bend: too-thick-to-bend'],
    ['thickness of a segment that bends', strider, (d, v) => { segment(d, 3).width = v; }, 300, 301, 'spine.3.bend: too-thick-to-bend'],
    ['step up in width between neighbors', ribbon, (d, v) => { evenSpine(d, 5, 200); segment(d, 4).width = v; }, 500, 501, 'spine.4.width: too-wide-for-neighbor'],
    ['step down in width between neighbors', ribbon, (d, v) => { evenSpine(d, 5, 200); segment(d, 0).width = v; }, 500, 501, 'spine.0.width: too-wide-for-neighbor'],
    ['fewest segments', ribbon, (d, v) => evenSpine(d, v, 300), 2, 1, 'spine: too-few'],
    ['most segments', ribbon, (d, v) => evenSpine(d, v, 100), 12, 13, 'spine: too-many'],
    ['shortest spine', ribbon, (d, v) => { evenSpine(d, 2, 125); segment(d, 0).length = v; }, 125, 124, 'spine: too-short'],
    ['longest spine', ribbon, (d, v) => { evenSpine(d, 10, 400); segment(d, 0).length = v; }, 400, 401, 'spine: too-long'],
    ['weakest heart', ribbon, (d, v) => { d.organs.heart = v; }, 5, 4, 'organs.heart: too-small'],
    ['most leg pairs', ribbonWithLeg(), (d, v) => legs(d, v), 4, 5, 'parts: too-many-leg'],
    ['most eyes', strider, (d, v) => eyes(d, v), 3, 4, 'parts: too-many-eye'],
    ['shortest leg', trundler, (d, v) => { first(d, 'leg').width = 30; first(d, 'leg').length = v; }, 100, 99, 'parts.6.length: too-small'],
    ['longest leg', trundler, (d, v) => { first(d, 'leg').length = v; }, 1500, 1501, 'parts.6.length: too-big'],
    ['thickest leg for its length', strider, (d, v) => { first(d, 'leg').width = v; }, 240, 241, 'parts.5.width: too-thick-to-fold'],
    ['highest knee', trundler, (d, v) => { first(d, 'leg').knee = v; }, 30, 29, 'parts.6.knee: too-small'],
    ['lowest knee', trundler, (d, v) => { first(d, 'leg').knee = v; }, 70, 71, 'parts.6.knee: too-big'],
    ['legs highest on the body', trundler, (d, v) => { first(d, 'leg').around = v; }, 60, 59, 'parts.6.around: too-near-middle'],
    ['legs lowest on the body', trundler, (d, v) => { first(d, 'leg').around = v; }, 150, 151, 'parts.6.around: too-near-middle'],
    // Trundler is 700 mm long and its legs 70 mm wide, so pairs need 84 mm between them: 12% of its length.
    ['closest leg pairs', trundler, (d, v) => { first(d, 'leg').along = v; }, 38, 39, 'parts.7.along: legs-too-close'],
    ['bluntest claws', strider, (d, v) => { first(d, 'claws').sharpness = v; }, 0, -1, 'parts.7.sharpness: too-small'],
    ['sharpest claws', strider, (d, v) => { first(d, 'claws').sharpness = v; }, 100, 101, 'parts.7.sharpness: too-big'],
    ['sharpest teeth', strider, (d, v) => { first(d, 'teeth').sharpness = v; }, 100, 101, 'parts.2.sharpness: too-big'],
    ['sharpest horn', trundler, (d, v) => { first(d, 'horn').sharpness = v; }, 100, 101, 'parts.5.sharpness: too-big'],
    ['hardest part', strider, (d, v) => { first(d, 'head').hardness = v; }, 100, 101, 'parts.0.hardness: too-big'],
    ['least breath', strider, (d, v) => { d.organs.lungs = v; }, 10, 9, 'organs.lungs: cannot-breathe'],
    ['least breath in water', ribbon, (d, v) => { d.organs.lungs = 0; d.organs.gills = v; }, 10, 9, 'organs.lungs: cannot-breathe'],
  ];

  test.each(rows)('%s', (_, base, set, lastAllowed, firstRefused, problem) => {
    expect(problemsWith(altered(base, (d) => set(d, lastAllowed)))).toEqual([]);
    expect(problemsWith(altered(base, (d) => set(d, firstRefused)))).toEqual([problem]);
  });

  test('a design may have 32 parts and no more', () => {
    const crowded = altered(ribbonWithLeg(), (d) => {
      const horn = first(trundler, 'horn');
      const fin = first(d, 'fin');
      for (let i = 0; i < 12; i++) d.parts.push({ ...horn, id: 200 + i });
      for (let i = 0; i < 7; i++) d.parts.push({ ...fin, id: 300 + i });
      for (let i = 0; i < 5; i++)
        d.parts.push({ ...first(d, 'eye'), id: 400 + i, mirrored: false });
      first(d, 'eye').mirrored = false;
      d.parts.push({ ...first(trundler, 'ear'), id: 500 });
    });
    const full = JSON.parse(crowded) as Design;
    expect(full.parts).toHaveLength(32);
    expect(problemsWith(JSON.stringify(full))).toEqual([]);
    full.parts.push({ ...first(trundler, 'ear'), id: 501, mirrored: false });
    expect(problemsWith(JSON.stringify(full))).toEqual(['parts: too-many']);
  });

  function segment(design: Design, index: number) {
    return design.spine[index] as Design['spine'][number];
  }

  function ribbonWithLeg(): Design {
    return { ...ribbon, parts: [...ribbon.parts, first(trundler, 'leg')] };
  }
});
