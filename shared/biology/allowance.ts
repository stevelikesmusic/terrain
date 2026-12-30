import type { Design } from '../design/format.ts';
import { nearestValid } from '../design/nearest.ts';
import type { Tuning } from '../tuning/tuning.ts';
import { dryWeightOf } from './body.ts';
import { growthOf } from './growth.ts';
import { chestRoom } from './organs.ts';

/** The numbers that decide which new designs are allowed. */
export type AllowanceTuning = Pick<Tuning, 'body' | 'growth' | 'organs'>;

const IN_CHEST = ['heart', 'lungs', 'gills', 'stomach'] as const;
const inChest = ({ organs }: Design) => IN_CHEST.reduce((sum, organ) => sum + organs[organ], 0);

/** How much of the growth budget a design takes. */
export const growthUsed = (design: Design, tuning: AllowanceTuning) =>
  growthOf(design, { dryWeightKg: dryWeightOf(design, tuning) }, tuning);

/**
 * Whether a player may make this: within the growth budget, with room in the chest for its organs. Only for new and
 * changed designs. A creature that is saved already lives on, even when these numbers change.
 */
export function isAllowed(design: Design, tuning: AllowanceTuning): boolean {
  return (
    growthUsed(design, tuning) <= tuning.growth.budget &&
    inChest(design) <= chestRoom(design, tuning)
  );
}

/** Sizes are tried in steps of this share of the whole, which is finer than a millimetre. */
const STEPS = 4096;

/** The largest design of the same build that is allowed. One that is allowed already comes back as it was. */
export function toAllowed(design: Design, tuning: AllowanceTuning): Design {
  if (isAllowed(design, tuning)) return design;
  const sized = (steps: number) => withRoomForOrgans(resized(design, steps / STEPS), tuning);
  // One step less than the whole is rounded to the whole, for when just the organs were too big.
  let [fits, tooBig] = [0, STEPS];
  while (tooBig - fits > 1) {
    const middle = Math.floor((fits + tooBig) / 2);
    if (isAllowed(sized(middle), tuning)) fits = middle;
    else tooBig = middle;
  }
  return sized(fits);
}

function resized(design: Design, share: number): Design {
  const smaller = <T extends { length: number; width: number }>(piece: T): T => ({
    ...piece,
    length: piece.length * share,
    width: piece.width * share,
  });
  const draft = { ...design, spine: design.spine.map(smaller), parts: design.parts.map(smaller) };
  return nearestValid(draft).design;
}

/**
 * Makes the biggest organ smaller until they fit, since the smallest may be as small as they get. Of organs of the same
 * size, the stomach goes first.
 */
function withRoomForOrgans(design: Design, tuning: AllowanceTuning): Design {
  const organs = { ...design.organs };
  const smaller = { ...design, organs };
  const room = chestRoom(design, tuning);
  while (inChest(smaller) > room) {
    const biggest = IN_CHEST.reduce((a, b) => (organs[b] >= organs[a] ? b : a));
    organs[biggest]--;
  }
  return smaller;
}
