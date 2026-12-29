import type { Design, Part, PartOf, PartType } from '../design/format.ts';
import { ribbon, strider, trundler } from './examples.ts';

/** For tests: every limit on a body, with a design just inside it and one just outside. */
export interface LimitCase {
  name: string;
  inside: Design;
  outside: Design;
  /** Where the problem with the outside design is, and what it is. */
  problem: string;
}

/** A copy of a design with one thing about it altered. */
export function altered(design: Design, alter: (draft: Design) => void): Design {
  const draft: Design = JSON.parse(JSON.stringify(design));
  alter(draft);
  return draft;
}

export function first<T extends PartType>(design: Design, type: T): PartOf<T> {
  return design.parts.find((part) => part.type === type) as PartOf<T>;
}

export function segment(design: Design, index: number) {
  return design.spine[index] as Design['spine'][number];
}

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

export function ribbonWithLeg(): Design {
  return { ...ribbon, parts: [...ribbon.parts, first(trundler, 'leg')] };
}

// Each row: what is limited, a base design, how to set it, the last value allowed, the first refused, the reason.
// biome-ignore format: one limit per line reads as a table
const bodyRows: [string, Design, (d: Design, value: number) => void, number, number, string][] = [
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
  // 15% of 1,000 mm is 150 mm, which is 22% of its length.
  ['closest pairs of long legs', trundler, (d, v) => { for (const p of d.parts) if (p.type === 'leg') p.length = 1000; first(d, 'leg').along = v; }, 28, 29, 'parts.7.along: legs-too-close'],
  ['closest that a short pair may stand to a long one', trundler, (d, v) => { first(d, 'leg').length = 1500; first(d, 'leg').along = v; }, 38, 39, 'parts.7.along: legs-too-close'],
  // Feet of 400 and 70 mm are 235 mm on average, and 40% of that is 14% of its length.
  ['closest pairs with long feet', trundler, (d, v) => { first(d, 'foot').length = 400; first(d, 'leg').along = v; }, 36, 37, 'parts.7.along: legs-too-close'],
  ['closest that long feet may stand to a leg without any', trundler, (d, v) => { first(d, 'foot').length = 400; d.parts = d.parts.filter(({ id }) => id !== 8); first(d, 'leg').along = v; }, 36, 37, 'parts.7.along: legs-too-close'],
  ['closest pairs when a long fin, which is no foot, is on a leg', trundler, (d, v) => { d.parts.unshift({ ...first(ribbon, 'fin'), id: 60, on: first(d, 'leg').id, length: 900 }); first(d, 'leg').along = v; }, 38, 39, 'parts.8.along: legs-too-close'],
  ['bluntest claws', strider, (d, v) => { first(d, 'claws').sharpness = v; }, 0, -1, 'parts.7.sharpness: too-small'],
  ['sharpest claws', strider, (d, v) => { first(d, 'claws').sharpness = v; }, 100, 101, 'parts.7.sharpness: too-big'],
  ['sharpest teeth', strider, (d, v) => { first(d, 'teeth').sharpness = v; }, 100, 101, 'parts.2.sharpness: too-big'],
  ['sharpest horn', trundler, (d, v) => { first(d, 'horn').sharpness = v; }, 100, 101, 'parts.5.sharpness: too-big'],
  ['hardest part', strider, (d, v) => { first(d, 'head').hardness = v; }, 100, 101, 'parts.0.hardness: too-big'],
  ['least breath', strider, (d, v) => { d.organs.lungs = v; }, 10, 9, 'organs.lungs: cannot-breathe'],
  ['least room between legs listed out of order', trundler, (d, v) => { d.parts.reverse(); first(d, 'leg').along = v; }, 62, 61, 'parts.3.along: legs-too-close'],
  // 61 x 2.5 is 152.5, and a third of 101 is 33.7: half a millimetre over is still over.
  ['step in width that is not a whole number', ribbon, (d, v) => { evenSpine(d, 5, 200); for (const s of d.spine) s.width = 100; segment(d, 0).width = 61; segment(d, 1).width = v; }, 152, 153, 'spine.1.width: too-wide-for-neighbor'],
  ['leg thickness that is not a whole number', trundler, (d, v) => { first(d, 'leg').length = 101; first(d, 'leg').width = v; }, 33, 34, 'parts.6.width: too-thick-to-fold'],
  ['widest leg', trundler, (d, v) => { first(d, 'leg').length = 1500; first(d, 'leg').along = 0; first(d, 'leg').width = v; }, 350, 351, 'parts.6.width: too-big'],
  ['highest part number', trundler, (d, v) => { first(d, 'horn').id = v; }, 9999, 10_000, 'parts.5.id: too-big'],
  ['strongest heart', strider, (d, v) => { d.organs.heart = v; }, 100, 101, 'organs.heart: too-big'],
  ['smallest brain', strider, (d, v) => { d.organs.brain = v; }, 5, 4, 'organs.brain: too-small'],
  ['biggest brain', strider, (d, v) => { d.organs.brain = v; }, 100, 101, 'organs.brain: too-big'],
  ['smallest stomach', strider, (d, v) => { d.organs.stomach = v; }, 5, 4, 'organs.stomach: too-small'],
  ['biggest stomach', strider, (d, v) => { d.organs.stomach = v; }, 100, 101, 'organs.stomach: too-big'],
  ['thickest covering', strider, (d, v) => { d.covering.thickness = v; }, 100, 101, 'covering.thickness: too-big'],
  ['furthest left', trundler, (d, v) => { first(d, 'horn').around = v; }, -179, -180, 'parts.5.around: too-small'],
  ['furthest right', trundler, (d, v) => { first(d, 'horn').around = v; }, 180, 181, 'parts.5.around: too-big'],
  ['pair nearest the top', trundler, (d, v) => { first(d, 'ear').around = v; }, 1, 0, 'parts.4.around: too-near-middle'],
  ['pair nearest the bottom', trundler, (d, v) => { first(d, 'ear').around = v; }, 179, 180, 'parts.4.around: too-near-middle'],
  ['least breath in water', ribbon, (d, v) => { d.organs.lungs = 0; d.organs.gills = v; }, 10, 9, 'organs.lungs: cannot-breathe'],
];

// biome-ignore format: one part per line reads as a table
const sizes: [PartType, shortest: number, longest: number, narrowest: number, widest: number][] = [
  ['head', 80, 600, 60, 500],
  ['tail', 100, 2500, 30, 500],
  ['foot', 30, 400, 30, 400],
  ['fin', 40, 900, 30, 700],
  ['mouth', 20, 400, 20, 400],
  ['teeth', 3, 80, 3, 60],
  ['eye', 10, 150, 10, 150],
  ['ear', 20, 500, 10, 300],
  ['horn', 20, 700, 10, 200],
  ['claws', 5, 150, 3, 50],
];
/** One of every part. */
export const everything = altered(strider, (d) => {
  d.parts.push(
    { ...first(trundler, 'ear'), id: 50 },
    { ...first(trundler, 'horn'), id: 51 },
    { ...first(ribbon, 'fin'), id: 52 },
  );
});
const sizeRows = sizes.flatMap(([type, shortest, longest, narrowest, widest]) => {
  const at = everything.parts.findIndex((part) => part.type === type);
  const row = (name: string, field: 'length' | 'width', allowed: number, refused: number) =>
    [
      `${name} ${type}`,
      everything,
      (d: Design, value: number) => {
        first(d, type)[field] = value;
      },
      allowed,
      refused,
      `parts.${at}.${field}: ${refused < allowed ? 'too-small' : 'too-big'}`,
    ] satisfies (typeof bodyRows)[number];
  return [
    row('shortest', 'length', shortest, shortest - 1),
    row('longest', 'length', longest, longest + 1),
    row('narrowest', 'width', narrowest, narrowest - 1),
    row('widest', 'width', widest, widest + 1),
  ];
});

/** Sets how many of a part there are, none of them with a twin. */
const number = (type: PartType) => (d: Design, count: number) => {
  const part = first(d, type);
  part.mirrored = false;
  for (let i = 1; i < count; i++) d.parts.push({ ...part, id: 100 + i } as Part);
};
const countRows: typeof bodyRows = [
  ['most heads', everything, number('head'), 1, 2, 'parts: too-many-head'],
  ['most tails', everything, number('tail'), 1, 2, 'parts: too-many-tail'],
  ['most mouths', everything, number('mouth'), 1, 2, 'parts: too-many-mouth'],
  ['most sets of teeth', everything, number('teeth'), 1, 2, 'parts: too-many-teeth'],
  ['most eyes one at a time', everything, number('eye'), 6, 7, 'parts: too-many-eye'],
  ['most ears', everything, number('ear'), 4, 5, 'parts: too-many-ear'],
  ['most horns', everything, number('horn'), 12, 13, 'parts: too-many-horn'],
  ['most fins', everything, number('fin'), 8, 9, 'parts: too-many-fin'],
  [
    'most fins when each sits on a pair of legs, and so counts twice',
    altered(everything, (d) => {
      first(d, 'fin').on = first(d, 'leg').id;
    }),
    number('fin'),
    4,
    5,
    'parts: too-many-fin',
  ],
];

export const limitCases: LimitCase[] = [...bodyRows, ...sizeRows, ...countRows].map(
  ([name, base, set, allowed, refused, problem]) => ({
    name,
    inside: altered(base, (d) => set(d, allowed)),
    outside: altered(base, (d) => set(d, refused)),
    problem,
  }),
);
