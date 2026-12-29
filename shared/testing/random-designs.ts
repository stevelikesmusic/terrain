import * as fc from 'fast-check';
import type { Design, Part, Segment } from '../design/format.ts';
import { BLOODS, COVERINGS, DIETS, PATTERNS, STYLES } from '../design/format.ts';
import { nearestValid } from '../design/nearest.ts';

/**
 * For tests: random valid designs with 0 to 8 legs. Valid by construction from the written limits, not by asking the
 * code under test, and so a little narrower than the limits themselves.
 */
const percent = fc.integer({ min: 0, max: 100 });
const between = (min: number, max: number) => fc.integer({ min, max });

const segment: fc.Arbitrary<Segment> = fc
  .record({ length: between(125, 333), width: between(150, 375), depth: between(60, 150) })
  .chain((size) => {
    const mostBend = size.width > size.length * 1.5 ? 15 : 45;
    return fc.record({
      length: fc.constant(size.length),
      width: fc.constant(size.width),
      depth: fc.constant(size.depth),
      bend: between(-mostBend, mostBend),
      hardness: percent,
    });
  });

type Loose = Record<string, unknown>;
const part = (type: keyof typeof STYLES, sizes: Loose): fc.Arbitrary<Loose> =>
  fc.record({
    type: fc.constant(type),
    style: fc.constantFrom(...STYLES[type]),
    along: percent,
    around: between(1, 179),
    mirrored: fc.constant(false),
    hardness: percent,
    ...(sizes as Record<string, fc.Arbitrary<unknown>>),
  });

const maybe = <T>(arbitrary: fc.Arbitrary<T>) => fc.option(arbitrary, { nil: undefined });

export const randomDesign: fc.Arbitrary<Design> = fc
  .array(segment, { minLength: 2, maxLength: 12 })
  .chain((spine) => {
    const spineLength = spine.reduce((sum, s) => sum + s.length, 0);
    /** Two pairs or more are at least a fifth of the spine apart, which these lengths leave room for. */
    const leg = (longest: number, longestFoot: number) =>
      between(30, Math.min(350, Math.floor(spineLength / 6))).chain((width) =>
        fc.record({
          nudge: between(0, 5),
          leg: part('leg', {
            around: between(60, 150),
            mirrored: fc.constant(true),
            width: fc.constant(width),
            length: between(Math.max(100, width * 3), longest),
            knee: between(30, 70),
          }),
          foot: maybe(part('foot', { length: between(30, longestFoot), width: between(30, 400) })),
          claws: maybe(
            part('claws', { length: between(5, 150), width: between(3, 50), sharpness: percent }),
          ),
        }),
      );
    return fc.record({
      spine: fc.constant(spine),
      head: part('head', { length: between(80, 600), width: between(60, 500) }),
      mouth: part('mouth', { length: between(20, 400), width: between(20, 400) }),
      teeth: maybe(
        part('teeth', { length: between(3, 80), width: between(3, 60), sharpness: percent }),
      ),
      eyes: fc.array(
        part('eye', {
          length: between(10, 150),
          width: between(10, 150),
          mirrored: fc.boolean(),
        }),
        { minLength: 1, maxLength: 3 },
      ),
      ears: fc.array(
        part('ear', { length: between(20, 500), width: between(10, 300), mirrored: fc.boolean() }),
        { maxLength: 2 },
      ),
      horns: fc.array(
        part('horn', {
          length: between(20, 700),
          width: between(10, 200),
          mirrored: fc.boolean(),
          sharpness: percent,
        }),
        { maxLength: 4 },
      ),
      tail: maybe(part('tail', { length: between(100, 2500), width: between(30, 500) })),
      fins: fc.array(
        part('fin', { length: between(40, 900), width: between(30, 700), mirrored: fc.boolean() }),
        { maxLength: 4 },
      ),
      legs: fc.oneof(
        { weight: 2, arbitrary: fc.array(leg(1500, 400), { maxLength: 1 }) },
        {
          weight: 3,
          arbitrary: fc.array(
            leg(
              Math.min(1500, Math.floor((spineLength * 4) / 3)),
              Math.min(400, Math.floor(spineLength / 2)),
            ),
            { minLength: 2, maxLength: 4 },
          ),
        },
      ),
      covering: fc.record({ type: fc.constantFrom(...COVERINGS), thickness: percent }),
      blood: fc.constantFrom(...BLOODS),
      organs: fc.record({
        heart: between(5, 100),
        lungs: between(10, 100),
        gills: percent,
        brain: between(5, 100),
        stomach: between(5, 100),
        diet: fc.constantFrom(...DIETS),
      }),
      color: fc.record({
        base: hexColor(),
        belly: hexColor(),
        accent: hexColor(),
        pattern: fc.constantFrom(...PATTERNS),
        patternSize: percent,
      }),
    });
  })
  .map((r) => {
    const parts: Loose[] = [];
    const add = (piece: Loose, on: unknown): number => {
      const id = parts.length + 1;
      parts.push({ ...piece, id, on });
      return id;
    };
    const head = add(r.head, 'spine');
    const mouth = add(r.mouth, head);
    if (r.teeth) add(r.teeth, mouth);
    for (const piece of [...r.eyes, ...r.ears]) add(piece, head);
    r.horns.forEach((horn, i) => {
      add(horn, i % 2 ? 'spine' : head);
    });
    const tail = r.tail && add(r.tail, 'spine');
    r.fins.forEach((fin, i) => {
      add(fin, i % 2 && tail ? tail : 'spine');
    });
    r.legs.forEach(({ leg, nudge, foot, claws }, i) => {
      const legId = add({ ...leg, along: i * 25 + nudge }, 'spine');
      const footId = foot && add(foot, legId);
      if (footId && claws) add(claws, footId);
    });
    const { spine, covering, blood, organs, color } = r;
    return { version: 1, spine, parts: parts as unknown as Part[], covering, blood, organs, color };
  });

function hexColor() {
  return fc.integer({ min: 0, max: 0xffffff }).map((n) => `#${n.toString(16).padStart(6, '0')}`);
}

/** For tests: what a buggy or careless builder screen might hold. The right kinds of fields with wild values. */
const wildNumber = fc.oneof(
  between(-200, 1200),
  between(-1_000_000, 1_000_000),
  fc.double({ min: -2, max: 100 }),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0),
);
const smallId = between(1, 14);
const PART_TYPES = Object.keys(STYLES) as (keyof typeof STYLES)[];
const HAS_SHARPNESS = ['horn', 'teeth', 'claws'];

const wildPart = fc.constantFrom(...PART_TYPES).chain((type) =>
  part(type, {
    id: smallId,
    on: fc.oneof(fc.constant('spine'), smallId),
    along: wildNumber,
    around: wildNumber,
    mirrored: fc.boolean(),
    length: wildNumber,
    width: wildNumber,
    hardness: wildNumber,
    ...(type === 'leg' ? { knee: wildNumber } : {}),
    ...(HAS_SHARPNESS.includes(type) ? { sharpness: wildNumber } : {}),
  }),
);

export const wildDraft: fc.Arbitrary<Design> = fc
  .record({
    design: randomDesign,
    spine: fc.array(
      fc.record({
        length: wildNumber,
        width: wildNumber,
        depth: wildNumber,
        bend: wildNumber,
        hardness: wildNumber,
      }),
      { maxLength: 16 },
    ),
    keepSpine: fc.boolean(),
    keepParts: fc.boolean(),
    extraParts: fc.array(wildPart, { maxLength: 40 }),
    organ: wildNumber,
    breath: wildNumber,
    color: fc.constantFrom('#ABCDEF', 'red', '', '#12345'),
  })
  .map(({ design, spine, keepSpine, keepParts, extraParts, organ, breath, color }) => ({
    ...design,
    spine: keepSpine ? design.spine : spine,
    parts: [...(keepParts ? design.parts : []), ...(extraParts as unknown as Part[])],
    organs: { ...design.organs, heart: organ, lungs: breath, gills: breath },
    covering: { ...design.covering, thickness: breath },
    color: { ...design.color, belly: color, patternSize: organ },
  }));

/** A valid design whose legs were then dragged anywhere along the body. */
export const draggedLegs: fc.Arbitrary<Design> = fc
  .tuple(randomDesign, fc.array(percent, { minLength: 4, maxLength: 4 }))
  .map(([design, places]) => {
    let leg = 0;
    const parts = design.parts.map((p) =>
      p.type === 'leg' ? { ...p, along: places[leg++] ?? 0 } : p,
    );
    return { ...design, parts };
  });

/** A valid design with two pairs of legs or more, as close together as the limits allow. */
export const crowdedLegs: fc.Arbitrary<Design> = fc
  .tuple(
    randomDesign.filter(({ parts }) => parts.filter(({ type }) => type === 'leg').length > 1),
    percent,
  )
  .map(([design, along]) => {
    const parts = design.parts.map((p) => (p.type === 'leg' ? { ...p, along } : p));
    return nearestValid({ ...design, parts }).design;
  });
