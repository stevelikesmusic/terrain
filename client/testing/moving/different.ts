import type { Design, Part } from '@terrain/shared/design/format.ts';
import { nearestValid } from '@terrain/shared/design/nearest.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { addLegs } from '../../builder/shaping.ts';

const painted = (design: Design, base: string) =>
  nearestValid(change(design, (d) => void Object.assign(d.color, { base }))).design;
const long = change(starter, (d) => {
  for (const segment of d.spine) segment.length = 210;
  for (const tail of partsOf(d, 'tail')) tail.length = 900;
});
const round = change(starter, (d) => {
  for (const segment of d.spine.slice(0, 6)) Object.assign(segment, { width: 640, length: 125 });
  for (const leg of partsOf(d, 'leg')) leg.length = 330;
});
export const tall = change(starter, (d) => {
  for (const segment of d.spine) segment.width = Math.round(segment.width * 0.8);
  for (const leg of partsOf(d, 'leg')) leg.length = 950;
});
/** Four pairs of legs along a long back. */
export const eightLegs = nearestValid(
  change(trundler, (d) => {
    for (const segment of d.spine) segment.length = 300;
    const legs = partsOf(d, 'leg');
    const feet = partsOf(d, 'foot');
    legs.forEach((leg, i) => void Object.assign(leg, { along: 10 + i * 27 }));
    d.parts.push({ ...legs[0], id: 90, along: 91 } as Part, { ...feet[0], id: 91, on: 90 } as Part);
  }),
).design;
/** With a rear end as large as it can be. */
export const heavy = painted(
  change(starter, (d) => {
    for (const segment of d.spine.slice(0, 4)) segment.width = 900;
  }),
  '#f08bb4',
);
export const heavyWithoutLegs = painted(withoutParts(heavy, 'leg', 'foot'), '#2aa198');

const onTwoLegs = change(starter, (d) => {
  const [, front] = partsOf(d, 'leg');
  d.parts = d.parts.filter(({ id, on }) => id !== front?.id && on !== front?.id);
});
const longRear = change(starter, (d) => {
  partsOf(d, 'leg').forEach((leg, i) => {
    leg.length = i === 0 ? 700 : 350;
  });
});

const withPairs = (more: number, design: Design) =>
  Array.from({ length: more }).reduce<Design>((body) => addLegs(body)?.design ?? body, design);

/** The first creature with a head and a tail of other sizes. */
const withEnds = (head: object, tail: object) =>
  change(starter, (d) => {
    for (const part of partsOf(d, 'head')) Object.assign(part, head);
    for (const part of partsOf(d, 'tail')) Object.assign(part, tail);
  });

/**
 * Bodies as different as the builder can make them. Three have no legs, and two a very large rear end. Then come the
 * longest tail, the biggest head, and a long, thin head, then those on two, six and eight legs, then two that kick
 * like frogs, and last some with more legs, close together.
 */
export const different = [
  starter,
  painted(long, '#5fae4b'),
  painted(round, '#8e5bd0'),
  painted(tall, '#3f7fd6'),
  ribbon,
  painted(withoutParts(starter, 'leg', 'foot'), '#e8604c'),
  heavy,
  heavyWithoutLegs,
  painted(withEnds({}, { length: 2500, width: 230 }), '#5cc3e8'),
  painted(withEnds({ length: 600, width: 500 }, {}), '#b5cf3f'),
  painted(withEnds({ style: 'long', length: 600, width: 260 }, {}), '#9a6a42'),
  strider,
  trundler,
  painted(eightLegs, '#d98a2b'),
  // On two legs with a short tail, and on four of which the rear ones are twice as long.
  painted(onTwoLegs, '#4fb286'),
  painted(longRear, '#c9a227'),
  // As a child adds legs in the builder: one more pair, and two.
  painted(withPairs(1, starter), '#e2703a'),
  painted(withPairs(2, starter), '#d65a9a'),
  painted(withPairs(1, round), '#8e5bd0'),
  painted(withPairs(2, round), '#8e5bd0'),
  painted(withPairs(2, long), '#5fae4b'),
  painted(withPairs(1, longRear), '#c9a227'),
];
