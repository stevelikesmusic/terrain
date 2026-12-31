import { type Age, type AgeTuning, ageAt } from '@terrain/shared/biology/age.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { type AgedBody, atAge } from '../creature/at-age.ts';
import { atEase } from '../creature/at-ease.ts';
import { standingAtAge } from '../creature/standing-at-age.ts';

const numbers = Object.entries(tuningFile.age).map(([name, { value }]) => [name, value]);
const tuning = { age: Object.fromEntries(numbers) } as AgeTuning;
const { babyMinutes, youngMinutes } = tuning.age;
const grownAt = babyMinutes + youngMinutes;

/** The ages at which a player can look at a creature: just hatched, halfway through its youth, grown, and very old. */
export const AGES = {
  baby: ageAt(0, 0, tuning),
  young: ageAt(babyMinutes + youngMinutes / 2, 0, tuning),
  grown: ageAt(grownAt, 0, tuning),
  old: ageAt(grownAt, 1, tuning),
} satisfies Record<string, Age>;

export type AgeName = keyof typeof AGES;

/** What there is to draw of a design at one of these ages. The design stays as it is. */
export function asItIsAt(design: Design, age: AgeName): { body: AgedBody; volumes: Volume[] } {
  const now = AGES[age];
  return { body: atAge(design, now), volumes: atEase(standingAtAge(design, now)) };
}
