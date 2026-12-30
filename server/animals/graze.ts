import { type Activity, about, STANDS } from './animal.ts';

/** Stands and eats. Food doesn't run out yet. */
export const graze: Activity = {
  appeal: () => 2,
  begin(_, { temper, chance }) {
    let left = about(temper.grazeSeconds, chance);
    return {
      next(_, __, seconds) {
        left -= seconds;
        return left > 0 ? STANDS : undefined;
      },
    };
  },
};
