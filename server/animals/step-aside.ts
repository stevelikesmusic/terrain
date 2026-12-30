import { type Activity, type Animal, type Around, apart, type Spot } from './animal.ts';

/** It goes on until it is this much further away than where it began to feel crowded. */
const ENOUGH = 1.4;
/** From a player this close to its middle, away is another way at every moment. It goes on ahead instead, in metres. */
const INSIDE = 0.4;
/** Ways to go, from straight away from the player to right back past them, in radians. */
const WAYS = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4];

const nearestPlayer = ({ place }: Animal, { players }: Around) =>
  players.reduce<Spot | undefined>(
    (best, one) => (best && apart(place, best) <= apart(place, one) ? best : one),
    undefined,
  );

/** Makes room for a player who comes very close, so that nobody finds an animal in the way. */
export const stepAside: Activity = {
  appeal: () => 0,
  isUrgent(animal, around) {
    const player = nearestPlayer(animal, around);
    return player !== undefined && apart(animal.place, player) < around.temper.asideMetres;
  },
  begin: () => ({
    // The player moves too, so it looks again all the time.
    next(animal, around) {
      const player = nearestPlayer(animal, around);
      const { asideMetres, asideShare } = around.temper;
      if (!player || apart(animal.place, player) > asideMetres * ENOUGH) return undefined;
      const to = roomBeyond(animal, player, around);
      return to && { to, share: asideShare };
    },
  }),
};

/** A place to step to, as straight away from the player as the ground allows. */
function roomBeyond({ place }: Animal, player: Spot, { temper, footing }: Around) {
  const isOn = apart(place, player) < INSIDE;
  const away = isOn ? place.heading : Math.atan2(place.x - player.x, place.z - player.z);
  for (const turn of WAYS) {
    const to = {
      x: place.x + Math.sin(away + turn) * temper.asideMetres,
      z: place.z + Math.cos(away + turn) * temper.asideMetres,
    };
    if (footing.isFirm(to) && footing.isDryTo(place, to)) return to;
  }
  return undefined;
}
