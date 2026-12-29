/**
 * Counts random bodies whose legs reach more than 20 mm into something while they walk, and how deep and how long:
 * `pnpm exec node client/testing/bodies/measure.ts ordinary 60`, or `crowded`. Takes about a minute for 60 bodies.
 */
import type { Design } from '@terrain/shared/design/format.ts';
import { strideMetres } from '@terrain/shared/movement/stride.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { crowdedLegs, randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { legOverlap, touching } from '../../creature/overlap.ts';
import { standing } from '../../creature/standing.ts';
import { Walking } from '../../creature/walking.ts';
import { MOST_STEPS_PER_SECOND, START, some } from './pick.ts';

const [kind = 'ordinary', count = '60'] = process.argv.slice(2);
const all = await some(kind === 'crowded' ? crowdedLegs : randomDesign, Number(count), 5);
const designs = all.filter(
  (design) => strideMetres(design, tuning) > 0 && touching(standing(design).volumes).length === 0,
);
const settings = { stride: tuning.stride, mostStepsPerSecond: MOST_STEPS_PER_SECOND };
/** A share of full speed, and radians a second. */
const WAYS = [
  { name: 'very slow', effort: 0.1, spin: 0 },
  { name: 'walk', effort: 0.3, spin: 0 },
  { name: 'full run', effort: 1, spin: 0 },
  { name: 'walk, turning', effort: 0.3, spin: Math.PI },
  { name: 'turning on the spot', effort: 0, spin: Math.PI },
];
const FRAME = 1 / 60;

/** The deepest touch in metres, the share of the time that legs touch, and the furthest that a standing foot slid. */
function measure(design: Design, { effort, spin }: (typeof WAYS)[number]) {
  const walking = new Walking(design, settings, START);
  const speed = effort * MOST_STEPS_PER_SECOND * strideMetres(design, tuning);
  let at = START;
  let [deepest, touches, looks, slid] = [0, 0, 0, 0];
  let before: { onGround: boolean; x: number; z: number }[] = [];
  for (let i = 1; i <= 120; i++) {
    const heading = at.heading + spin * FRAME;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    at = { x: at.x + sin * speed * FRAME, z: at.z + cos * speed * FRAME, heading };
    walking.move(at, FRAME);
    const { legs, volumes } = walking.body();
    const feet = legs.map(({ ankle, onGround }) => ({
      onGround,
      x: at.x + ankle.x * cos + ankle.z * sin,
      z: at.z - ankle.x * sin + ankle.z * cos,
    }));
    for (const [n, foot] of feet.entries()) {
      const last = before[n];
      if (last?.onGround && foot.onGround)
        slid = Math.max(slid, Math.hypot(foot.x - last.x, foot.z - last.z));
    }
    before = feet;
    if (i < 60 || i % 3 > 0) continue;
    looks += 1;
    const now = Math.max(...volumes.flatMap((a) => volumes.map((b) => legOverlap(a, b))));
    if (now > 0.02) touches += 1;
    deepest = Math.max(deepest, now);
  }
  return { deepest, share: touches / looks, slid };
}

console.log(`${kind}: ${designs.length} bodies that walk, with legs clear while they stand`);
for (const way of WAYS) {
  const found = designs.map((design) => measure(design, way));
  const touch = found.filter(({ share }) => share > 0);
  const clearly = touch.filter(({ deepest, share }) => deepest > 0.04 && share > 0.15);
  const slide = found.filter(({ slid }) => slid > 0.001);
  console.log(
    `${way.name}: ${touch.length} touch, ${clearly.length} of them deeper than 40 mm and over 15% of the time, ${slide.length} slide`,
  );
}
