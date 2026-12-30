import { type Activity, type Animal, type Around, apart, type Spot } from './animal.ts';

/** It goes on until it is this much further away than where it began to feel crowded. */
const ENOUGH = 1.4;
/** From a player this close to its middle, away is another way at every moment. It goes on ahead instead, in metres. */
const INSIDE = 0.4;
/** Ways to go, from straight away from the player to right back past them, in radians. */
const WAYS = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4];
/** The cosine of the angle between its way and straight away from the player, up to which it keeps to its way. */
const LEADS_AWAY = -0.6;
/** A new way goes at most this far to one side of straight away from them, in radians. */
const ASIDE = Math.PI / 2;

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
  begin() {
    let way: number | undefined;
    return {
      // The player moves too, so it looks again all the time.
      next(animal, around) {
        const player = nearestPlayer(animal, around);
        const { asideMetres, asideShare } = around.temper;
        if (!player || apart(animal.place, player) > asideMetres * ENOUGH) return undefined;
        way = wayFrom(animal, player, around, way);
        return way === undefined
          ? undefined
          : {
              to: spotAt(animal.place, way, asideMetres),
              share: hurry(apart(animal.place, player) / asideMetres, asideShare),
            };
      },
    };
  },
};

/**
 * The way to go, as straight away from the player as the ground allows. It keeps to the way it chose for as long as that
 * leads away at all: a player who follows it goes round it, and always straight away from them would lead it in circles.
 */
function wayFrom({ place }: Animal, player: Spot, around: Around, chosen: number | undefined) {
  const { temper, footing } = around;
  const isOn = apart(place, player) < INSIDE;
  const away = isOn ? place.heading : Math.atan2(place.x - player.x, place.z - player.z);
  const isFree = (way: number) => {
    const to = spotAt(place, way, temper.asideMetres);
    return footing.isFirm(to) && footing.isDryTo(place, to);
  };
  const stillLeadsAway = chosen !== undefined && (isOn || Math.cos(chosen - away) > LEADS_AWAY);
  if (stillLeadsAway && isFree(chosen)) return chosen;
  // It turns no further than it has to.
  const turn = Math.atan2(Math.sin(place.heading - away), Math.cos(place.heading - away));
  const easiest = away + Math.max(-ASIDE, Math.min(ASIDE, turn));
  return [easiest, ...WAYS.map((way) => away + way)].find(isFree);
}

const spotAt = ({ x, z }: Spot, way: number, metres: number): Spot => ({
  x: x + Math.sin(way) * metres,
  z: z + Math.cos(way) * metres,
});

/** The nearer someone is, the faster it goes. From halfway on, that is its full walk, so that it isn't overtaken. */
const hurry = (near: number, share: number) =>
  share + (1 - share) * Math.max(0, Math.min(1, 2 * (1 - near)));
