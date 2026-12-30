import { at, type Rest, type Turn } from './posing.ts';

/** How a creature bends to reach the ground. `bow` is how far its front sinks, as a share of its legs. */
export interface Down {
  neck: Turn['pitch'];
  head: Turn['pitch'];
  bow: number;
}

/** A head that eats points this far down, and a neck turns down this far at most, in radians. */
const NOSE_DOWN = -1.05;
const MOST_DOWN = -2.1;
/** When that isn't enough, its front legs bend this far at most, as a share of their length. */
const MOST_BOW = 0.24;
/** The mouth stops this far above the ground, in metres. */
const ABOVE = 0.03;

/**
 * How far the head and the neck turn for the mouth to be at the ground, or as near to it as the neck is long.
 * `noseAt` says how high the nose is, bent like this.
 */
export function reachDown({ headRadius, headThick }: Rest, noseAt: (down: Down) => number): Down {
  const lowest = Math.max(headRadius, headThick) + ABOVE;
  // The head goes down first, then the neck, and the front legs only as far as that isn't enough.
  const level = { neck: 0, head: 0, bow: 0 };
  const heads = (head: number) => ({ ...level, head });
  const necks = (neck: number) => ({ ...level, head: NOSE_DOWN, neck });
  const bows = (bow: number) => ({ head: NOSE_DOWN, neck: MOST_DOWN, bow });
  if (noseAt(heads(NOSE_DOWN)) < lowest)
    return heads(deepest(lowest, NOSE_DOWN, (turn) => noseAt(heads(turn))));
  if (noseAt(necks(MOST_DOWN)) < lowest)
    return necks(deepest(lowest, MOST_DOWN, (turn) => noseAt(necks(turn))));
  return bows(deepest(lowest, MOST_BOW, (bow) => noseAt(bows(bow))));
}

/** The furthest turn, up to this one, that keeps the nose this high. */
function deepest(lowest: number, most: number, heightAt: (turn: number) => number) {
  if (heightAt(most) >= lowest) return most;
  let [free, low] = [0, most];
  for (let i = 0; i < 20; i++) {
    const middle = (free + low) / 2;
    if (heightAt(middle) >= lowest) free = middle;
    else low = middle;
  }
  return free;
}

/** The height of the nose over a neck whose end is this high. */
export const noseOver = ({ headLong }: Rest, neck: number, head: number) =>
  neck + headLong * Math.sin(head);
export const neckOf = ({ trunk }: Rest) => at(trunk, trunk.length - 1).y;
