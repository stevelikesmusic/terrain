import { type Activity, type Animal, type Around, about, apart, nearestTo } from './animal.ts';
import type { Player } from './players.ts';

/** It has come near enough when it is this close to where it wanted to be, in metres. */
const THERE = 0.3;
/** After so many seconds on its way, it gives up. */
const PATIENCE = 12;

const boredUntil = new WeakMap<Animal, number>();

/** Someone who has stood still for a while, near it and where its group lives. */
function whoStands({ place }: Animal, { players, temper, home }: Around): Player | undefined {
  const { curiousMetres, noticeMetres, trustsAfterSeconds, homeMetres } = temper;
  if (curiousMetres === 0) return undefined;
  return nearestTo(
    place,
    players.filter(
      (player) =>
        player.stillFor > trustsAfterSeconds &&
        apart(player, place) < noticeMetres &&
        apart(player, home) < homeMetres,
    ),
  );
}

/** Comes a little closer to someone who stands still, and has a good look. It lets anyone who moves go. */
export const visit: Activity = {
  appeal: () => 0,
  isUrgent(animal, around) {
    if (around.now < (boredUntil.get(animal) ?? 0)) return false;
    return whoStands(animal, around) !== undefined;
  },
  begin(animal, { temper, chance }) {
    let onTheWay = PATIENCE;
    let looks = about(2 * temper.watchSeconds, chance);
    const share = temper.strollShare;
    return {
      next({ place }, around, seconds) {
        const player = whoStands(animal, around);
        if (player && looks > 0 && onTheWay > 0) {
          const far = apart(place, player);
          const mind = { watches: player.id };
          const to = nearTo(animal, player, temper.curiousMetres);
          const isFree = around.footing.isFirm(to) && around.footing.isDryTo(place, to);
          if (far > temper.curiousMetres + THERE && isFree) {
            onTheWay -= seconds;
            return { to, share, mind };
          }
          looks -= seconds;
          return { share: 0, mind };
        }
        boredUntil.set(animal, around.now + about(temper.boredSeconds, chance));
        return undefined;
      },
    };
  },
};

/** The place on its side of the player that is this far from them. */
function nearTo({ place }: Animal, player: Player, metres: number) {
  const share = metres / (apart(place, player) || 1);
  return {
    x: player.x + (place.x - player.x) * share,
    z: player.z + (place.z - player.z) * share,
  };
}
