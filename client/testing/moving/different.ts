import type { Design } from '@terrain/shared/design/format.ts';
import { nearestValid } from '@terrain/shared/design/nearest.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { ribbon } from '@terrain/shared/testing/examples.ts';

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
const tall = change(starter, (d) => {
  for (const segment of d.spine) segment.width = Math.round(segment.width * 0.8);
  for (const leg of partsOf(d, 'leg')) leg.length = 950;
});
/** With a rear end as large as it can be. */
export const heavy = painted(
  change(starter, (d) => {
    for (const segment of d.spine.slice(0, 4)) segment.width = 900;
  }),
  '#f08bb4',
);
export const heavyWithoutLegs = painted(withoutParts(heavy, 'leg', 'foot'), '#2aa198');

/** Bodies as different as the builder can make them. Three have no legs, and two a very large rear end. */
export const different = [
  starter,
  painted(long, '#5fae4b'),
  painted(round, '#8e5bd0'),
  painted(tall, '#3f7fd6'),
  ribbon,
  painted(withoutParts(starter, 'leg', 'foot'), '#e8604c'),
  heavy,
  heavyWithoutLegs,
];
