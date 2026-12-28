import { type Design, DIETS } from '../../../shared/design/format.ts';
import { change, tuning } from '../../../shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '../../../shared/testing/examples.ts';
import { live } from './life.ts';
import { ZONES } from './zones.ts';

/** Prints how each example creature, on each diet, would live in each zone. */
const MINUTES = 45;
const examples = { strider, trundler, ribbon };

const cell = (design: Design, zone: (typeof ZONES)[keyof typeof ZONES]) => {
  const { minutes, ranOutOf, searching } = live(design, [{ zone, minutes: MINUTES }], tuning);
  return ranOutOf ? `no ${ranOutOf} ${minutes.toFixed(0)} min` : `${(searching * 100).toFixed(0)}%`;
};

console.log(`Share of a ${MINUTES}-minute life spent looking for food and water, or what ran out:`);
for (const [name, example] of Object.entries(examples)) {
  const rows = DIETS.map((diet) => {
    const design = change(example, (copy) => {
      copy.organs.diet = diet;
    });
    return [
      diet,
      Object.fromEntries(Object.entries(ZONES).map(([z, zone]) => [z, cell(design, zone)])),
    ];
  });
  console.log(`\n${name}, ${example.blood}-blooded`);
  console.table(Object.fromEntries(rows));
}
