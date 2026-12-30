import { type Activity, type Animal, type Around, about, nearestTo, STANDS } from './animal.ts';

/** Until when an animal is used to those near it. */
const isUsedTo = new WeakMap<Animal, number>();

const someoneNear = ({ place }: Animal, { players, temper }: Around) =>
  nearestTo(
    place,
    players.filter(({ x, z }) => Math.hypot(x - place.x, z - place.z) < temper.noticeMetres),
  );

/** Stops, lifts its head and looks at a player who is near. After a while, it is used to them for some time. */
export const watch: Activity = {
  appeal: () => 0,
  isUrgent: (animal, around) =>
    around.now >= (isUsedTo.get(animal) ?? 0) && someoneNear(animal, around) !== undefined,
  begin(animal, { temper, chance }) {
    let left = about(temper.watchSeconds, chance);
    return {
      next(_, around, seconds) {
        const player = someoneNear(animal, around);
        left -= seconds;
        if (player && left > 0) return { ...STANDS, mind: { watches: player.id } };
        // Someone who comes again later is new to it.
        const used = player ? about(temper.usedToSeconds, chance) : 0;
        isUsedTo.set(animal, around.now + used);
        return undefined;
      },
    };
  },
};
