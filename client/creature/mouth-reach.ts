import { at, type Rest, type Turn } from './posing.ts';

/** How a creature holds itself for its mouth to get somewhere. `bow` is how far it sinks, as a share of its legs. */
export interface Reach {
  neck: Turn['pitch'];
  head: Turn['pitch'];
  bow: number;
}

/** A head that eats points this far down, and a neck turns down this far at most, in radians. */
const NOSE_DOWN = -1.05;
const MOST_DOWN = -2.1;
/** The same for a head that reaches up. */
const NOSE_UP = 0.8;
const MOST_UP = 1.2;
/** For leaves the neck turns up less: further, it would take the mouth back over the body and hardly any higher. */
const LEAVES_UP = 0.15;
/** How far it sinks at most when that isn't enough, as a share of the length of its legs. */
const MOST_BOW = 0.75;
/** The mouth stops this far above the ground, in metres. */
const ABOVE = 0.03;

/**
 * How far the head and the neck turn for the mouth to be at this height, or as near to it as the neck is long. Without a
 * height, it is at the ground. `noseAt` says how high the nose is, held like this.
 */
export function reachMouth(
  { headRadius, headThick }: Rest,
  noseAt: (reach: Reach) => number,
  height = 0,
  leaves = false,
): Reach {
  const aim = Math.max(height, Math.max(headRadius, headThick) + ABOVE);
  // The head goes first, then the neck, and the legs only as far as that isn't enough.
  const level = { neck: 0, head: 0, bow: 0 };
  const isUp = noseAt(level) < aim;
  const [most, far] = isUp ? [NOSE_UP, leaves ? LEAVES_UP : MOST_UP] : [NOSE_DOWN, MOST_DOWN];
  const isPast = (reach: Reach) => (isUp ? noseAt(reach) > aim : noseAt(reach) < aim);
  /** The furthest turn, up to this one, that doesn't go past. */
  const upTo = (limit: number, held: (turn: number) => Reach) => {
    if (!isPast(held(limit))) return held(limit);
    let [short, past] = [0, limit];
    for (let i = 0; i < 20; i++) {
      const middle = (short + past) / 2;
      if (isPast(held(middle))) past = middle;
      else short = middle;
    }
    return held(short);
  };
  const heads = (head: number) => ({ ...level, head });
  const necks = (neck: number) => ({ ...level, head: most, neck });
  if (isPast(heads(most))) return upTo(most, heads);
  // Nothing bows to reach up.
  if (isUp || isPast(necks(far))) return upTo(far, necks);
  return upTo(MOST_BOW, (bow) => ({ head: most, neck: far, bow }));
}

/** The height of the nose over a neck whose end is this high. */
export const noseOver = ({ headLong }: Rest, neck: number, head: number) =>
  neck + headLong * Math.sin(head);
export const neckOf = ({ trunk }: Rest) => at(trunk, trunk.length - 1).y;
