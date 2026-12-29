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

/**
 * Whether a player may make this: within the growth budget, with room in the chest for its organs. Only for new and
 * changed designs. A creature that is saved already lives on, even when these numbers change.
 */
export function isAllowed(design: Design, tuning: AllowanceTuning): boolean {
  const growth = growthOf(design, { dryWeightKg: dryWeightOf(design, tuning) }, tuning);
  return growth <= tuning.growth.budget && inChest(design) <= chestRoom(design, tuning);
}

/** Halving the difference this often gets closer than a millimetre. */
const HALVINGS = 12;

/** The largest design of the same build that is allowed. One that is allowed already comes back as it was. */
export function toAllowed(design: Design, tuning: AllowanceTuning): Design {
  if (isAllowed(design, tuning)) return design;
  const sized = (share: number) => withRoomForOrgans(resized(design, share), tuning);
  const whole = sized(1);
  if (isAllowed(whole, tuning)) return whole;
  let [fits, tooBig] = [0, 1];
  for (let i = 0; i < HALVINGS; i++) {
    const middle = (fits + tooBig) / 2;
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

/** Makes the biggest organ smaller until they fit, since the smallest may be as small as they get. */
function withRoomForOrgans(design: Design, tuning: AllowanceTuning): Design {
  const organs = { ...design.organs };
  const smaller = { ...design, organs };
  const room = chestRoom(design, tuning);
  while (inChest(smaller) > room) {
    const biggest = IN_CHEST.reduce((a, b) => (organs[b] > organs[a] ? b : a));
    organs[biggest]--;
  }
  return smaller;
}
