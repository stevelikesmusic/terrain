import { type AllowanceTuning, isAllowed, toAllowed } from '@terrain/shared/biology/allowance.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Shaped } from './shaping.ts';

// The server refuses a creature that takes too much growth. So that nobody hears of that only after pressing the
// button, nothing on this page ever makes one.

/** Halving a pull this often finds where it has to stop to within a pixel. */
const HALVINGS = 10;

/** As much of a pull as there is growth left for. `pullBy` gives the body after this share of the pull. */
export function pullWithin(
  from: Design,
  pullBy: (share: number) => Shaped,
  allowance: AllowanceTuning,
): Shaped {
  const whole = pullBy(1);
  if (isAllowed(whole.design, allowance)) return whole;
  const stopped = 'all grown';
  // Its creature was saved when more was allowed.
  if (!isAllowed(from, allowance)) return { design: toAllowed(whole.design, allowance), stopped };
  let design = from;
  let [fits, tooFar] = [0, 1];
  for (let i = 0; i < HALVINGS; i++) {
    const middle = (fits + tooFar) / 2;
    const part = pullBy(middle).design;
    if (isAllowed(part, allowance)) [fits, design] = [middle, part];
    else tooFar = middle;
  }
  return { design, stopped };
}

/** What is known when the page opens. Texts are as `saveDesign` writes them. */
interface Kept {
  /** The player's creature on the server. */
  saved: Design | null;
  /** The last one shown on this device. */
  draft: string | null;
  /** What was saved on the server when that was made: nothing yet if it is empty. */
  begunFrom: string | null;
}

/** The creature to go on with: changes that were not saved yet, unless something else was saved in the meantime. */
export function openedWith({ saved, draft, begunFrom }: Kept, allowance: AllowanceTuning): Design {
  const now = saved ? saveDesign(saved) : '';
  const loaded = draft !== null && (begunFrom ?? '') === now ? loadDesign(draft) : undefined;
  if (loaded?.ok && draft !== now) return toAllowed(loaded.design, allowance);
  return saved ?? toAllowed(starter, allowance);
}
