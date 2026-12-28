import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import type { Design, PartType } from './format.ts';
import { altered, first, limitCases, ribbonWithLeg, segment } from '../testing/limit-cases.ts';
import { randomDesign } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { loadDesign, saveDesign } from './save.ts';

/** A copy of a design with one thing about it altered, as saved text. */
const alteredText = (...change: Parameters<typeof altered>) => saveDesign(altered(...change));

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
      randomRuns(500),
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
    await fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), expectRefusedOrValid),
      randomRuns(100),
    );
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
      randomRuns(1000),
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
      alteredText(strider, (d) => {
        loosely(d).version = 2;
      }),
      'version: unknown-version',
    ],
    [
      'a design with a field nobody asked for',
      alteredText(strider, (d) => {
        loosely(d).strength = 999;
      }),
      'strength: unknown-field',
    ],
    [
      'a part with a field nobody asked for',
      alteredText(strider, (d) => {
        loosely(d.parts[0]).damage = 999;
      }),
      'parts.0.damage: unknown-field',
    ],
    [
      'a field that belongs to another part type',
      alteredText(strider, (d) => {
        loosely(first(d, 'head')).knee = 50;
      }),
      'parts.0.knee: unknown-field',
    ],
    [
      'a missing field',
      alteredText(strider, (d) => {
        delete loosely(d.organs).heart;
      }),
      'organs.heart: missing',
    ],
    [
      'a number written as text',
      alteredText(strider, (d) => {
        loosely(d.organs).heart = '60';
      }),
      'organs.heart: wrong-kind',
    ],
    [
      'a fraction',
      alteredText(strider, (d) => {
        d.organs.heart = 60.5;
      }),
      'organs.heart: not-whole',
    ],
    [
      'a part type that does not exist',
      alteredText(strider, (d) => {
        loosely(d.parts[0]).type = 'wing';
      }),
      'parts.0.type: unknown-choice',
    ],
    [
      'a part type borrowed from the language itself',
      alteredText(strider, (d) => {
        loosely(d.parts[0]).type = 'constructor';
      }),
      'parts.0.type: unknown-choice',
    ],
    [
      'a diet that does not exist',
      alteredText(strider, (d) => {
        loosely(d.organs).diet = 'metal';
      }),
      'organs.diet: unknown-choice',
    ],
    [
      'a design from a newer game that also has new fields',
      alteredText(strider, (d) => {
        Object.assign(d, { version: 2, feathers: 'long' });
      }),
      'version: unknown-version',
    ],
    [
      'a yes-or-no written as text',
      alteredText(strider, (d) => {
        loosely(first(d, 'eye')).mirrored = 'yes';
      }),
      `parts.${strider.parts.findIndex((part) => part.type === 'eye')}.mirrored: wrong-kind`,
    ],
    [
      'something else where a list belongs',
      alteredText(strider, (d) => {
        loosely(d).parts = {};
      }),
      'parts: wrong-kind',
    ],
    [
      'something else where a part belongs',
      alteredText(strider, (d) => {
        loosely(d.parts)[0] = 'head';
      }),
      'parts.0: wrong-kind',
    ],
    [
      'something else where a group of fields belongs',
      alteredText(strider, (d) => {
        loosely(d).color = 'red';
      }),
      'color: wrong-kind',
    ],
    [
      'a parent that is neither a number nor the spine',
      alteredText(strider, (d) => {
        loosely(first(d, 'tail')).on = 'head';
      }),
      `parts.${strider.parts.findIndex((part) => part.type === 'tail')}.on: wrong-kind`,
    ],
    [
      'a color inside a list',
      alteredText(strider, (d) => {
        loosely(d.color).base = ['#aabbcc'];
      }),
      'color.base: not-a-color',
    ],
    [
      'a color with something before it',
      alteredText(strider, (d) => {
        d.color.base = 'x#aabbcc';
      }),
      'color.base: not-a-color',
    ],
    [
      'a color with something after it',
      alteredText(strider, (d) => {
        d.color.base = '#aabbcc;x';
      }),
      'color.base: not-a-color',
    ],
    [
      'a color that is not a color',
      alteredText(strider, (d) => {
        d.color.base = 'url(x)';
      }),
      'color.base: not-a-color',
    ],
  ])('%s is refused with the reason', (_, text, problem) => {
    expect(problemsWith(text)).toEqual([problem]);
  });

  test('thousands of unknown fields are refused with one problem, not thousands', () => {
    const extra = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`x${i}`, 1]));
    expect(problemsWith(JSON.stringify({ ...strider, ...extra }))).toEqual(['x0: unknown-field']);
  });

  test('a minus zero is read as the plain zero it would be saved as', () => {
    const text = alteredText(strider, (d) => {
      segment(d, 1).bend = 0;
    }).replace('"bend":0', '"bend":-0');
    const loaded = loadDesign(text);
    expect(loaded).toEqual({ ok: true, design: JSON.parse(saveDesign(JSON.parse(text))) });
  });

  test('every separate problem is reported, not only the first', () => {
    const text = alteredText(strider, (d) => {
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
      alteredText(strider, (d) => {
        first(d, 'foot').on = 99;
      }),
      'parts.6.on: no-such-part',
    ],
    [
      'claws on an eye',
      alteredText(strider, (d) => {
        first(d, 'claws').on = 13;
      }),
      'parts.7.on: wrong-place',
    ],
    [
      'a part attached to itself',
      alteredText(trundler, (d) => {
        first(d, 'horn').on = 3;
      }),
      'parts.5.on: wrong-place',
    ],
    [
      'two parts with one id',
      alteredText(strider, (d) => {
        first(d, 'tail').id = 5;
      }),
      'parts.7.id: repeated-id',
    ],
    [
      'two feet on one leg',
      alteredText(trundler, (d) => {
        d.parts[d.parts.length - 1] = { ...first(d, 'foot'), id: 9 };
      }),
      'parts.11.on: too-many',
    ],
    [
      'two sets of claws on one foot',
      alteredText(strider, (d) => {
        d.parts.push({ ...first(d, 'claws'), id: 60 });
      }),
      'parts.8.on: too-many',
    ],
    [
      'a single leg without its twin',
      alteredText(strider, (d) => {
        first(d, 'leg').mirrored = false;
      }),
      'parts.5.mirrored: needs-twin',
    ],
    [
      'a foot with a twin on the same leg',
      alteredText(strider, (d) => {
        first(d, 'foot').around = 90;
        first(d, 'foot').mirrored = true;
      }),
      'parts.6.mirrored: no-twin',
    ],
    [
      'a mirrored part on the middle line, where its twin would overlap it',
      alteredText(trundler, (d) => {
        first(d, 'horn').mirrored = true;
      }),
      'parts.5.around: too-near-middle',
    ],
    [
      'a mirrored part placed on the left, where its twin belongs',
      alteredText(trundler, (d) => {
        first(d, 'ear').around = -45;
      }),
      'parts.4.around: too-near-middle',
    ],
    [
      'no mouth',
      alteredText(strider, (d) => removeParts(d, 'teeth', 'mouth')),
      'parts: needs-mouth',
    ],
    ['no eyes', alteredText(strider, (d) => removeParts(d, 'eye')), 'parts: needs-eye'],
  ])('%s is refused', (_, text, problem) => {
    expect(problemsWith(text)).toEqual([problem]);
  });

  test.each(['head', 'tail', 'mouth', 'teeth', 'foot', 'claws'] as const)(
    'a %s cannot have a twin',
    (type) => {
      const text = alteredText(strider, (d) => {
        Object.assign(first(d, type), { mirrored: true, around: 90 });
      });
      const at = strider.parts.findIndex((part) => part.type === type);
      expect(problemsWith(text)).toEqual([`parts.${at}.mirrored: no-twin`]);
    },
  );

  test('two parts attached in a loop are refused', () => {
    const text = alteredText(trundler, (d) => {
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
  test.each(limitCases)('$name', ({ inside, outside, problem }) => {
    expect(problemsWith(saveDesign(inside))).toEqual([]);
    expect(problemsWith(saveDesign(outside))).toEqual([problem]);
  });

  test('a design may have 32 parts and no more', () => {
    const crowded = alteredText(ribbonWithLeg(), (d) => {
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
});
