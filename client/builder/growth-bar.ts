import { type AllowanceTuning, growthUsed, isAllowed } from '@terrain/shared/biology/allowance.ts';
import type { Design } from '@terrain/shared/design/format.ts';

/** What the bar shows, as shares of its length, one behind the other. */
export interface GrowthBar {
  /** Taken for good. */
  used: number;
  /** What the change that is going on will take. */
  taking: number;
  /** What it will give back. */
  giving: number;
  /** Whole points that are still there after it. */
  left: number;
  /** Whether that is more than there is. */
  isTooMuch: boolean;
}

/** `from` is the creature as it is, and `now` as it would be after the change that is going on. */
export function growthBar(from: Design, now: Design, allowance: AllowanceTuning): GrowthBar {
  const { budget } = allowance.growth;
  const [before, after] = [from, now].map((design) => growthUsed(design, allowance)) as [
    number,
    number,
  ];
  // One that was saved when more was allowed can use more than there is.
  const share = (growth: number) => Math.min(1, growth / budget);
  return {
    used: share(Math.min(before, after)),
    taking: Math.max(0, share(after) - share(before)),
    giving: Math.max(0, share(before) - share(after)),
    left: Math.max(0, Math.floor(budget - after)),
    isTooMuch: !isAllowed(now, allowance),
  };
}
