import type { Design } from '../design/format.ts';
import { nearestValid } from '../design/nearest.ts';
import type { Tuning } from '../tuning/tuning.ts';
import { dryWeightOf } from './body.ts';
import { growthOf } from './growth.ts';
import { chestRoom } from './organs.ts';

/** The numbers that decide which new designs are allowed. */
export type AllowanceTuning = Pick<Tuning, 'body' | 'growth' | 'organs'>;

const inChest = ({ organs: { heart, lungs, gills, stomach } }: Design) =>
  heart + lungs + gills + stomach;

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

function withRoomForOrgans(design: Design, tuning: AllowanceTuning): Design {
  const share = chestRoom(design, tuning) / inChest(design);
  if (share >= 1) return design;
  const { organs } = design;
  const smaller = {
    ...organs,
    heart: Math.floor(organs.heart * share),
    lungs: Math.floor(organs.lungs * share),
    gills: Math.floor(organs.gills * share),
    stomach: Math.floor(organs.stomach * share),
  };
  return nearestValid({ ...design, organs: smaller }).design;
}
