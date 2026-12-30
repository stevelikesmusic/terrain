import { type Activity, about, type Deed, STANDS } from './animal.ts';

const rests = new WeakSet<Deed>();

/** Stands quietly for a while, but not twice in a row. */
export const rest: Activity = {
  appeal: ({ deed }) => (rests.has(deed) ? 0 : 0.7),
  begin(_, { temper, chance }) {
    let left = about(temper.restSeconds, chance);
    const deed: Deed = {
      next(_, __, seconds) {
        left -= seconds;
        return left > 0 ? STANDS : undefined;
      },
    };
    rests.add(deed);
    return deed;
  },
};
