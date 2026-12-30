import { type Activity, about, STANDS } from './animal.ts';

/** Stands quietly for a while. */
export const rest: Activity = {
  appeal: () => 0.7,
  begin(_, { temper, chance }) {
    let left = about(temper.restSeconds, chance);
    return {
      next(_, __, seconds) {
        left -= seconds;
        return left > 0 ? STANDS : undefined;
      },
    };
  },
};
