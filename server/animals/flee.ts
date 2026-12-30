import { type Activity, type Animal, type Around, about, apart, STANDS } from './animal.ts';
import type { Player } from './players.ts';
import { wayOut } from './way-out.ts';

/** So often it looks for a better way, in seconds, and so far ahead it sees water, in metres. */
const LOOKS_EVERY = 0.4;
const SEES_WATER = 4;
/** It runs towards a place this far ahead, so that it never slows down for it. */
const ONWARD = 6;
/**
 * Someone faster than it, who is within this many times the distance that it steps aside for, will catch it. Then it
 * walks on and lets them by.
 */
const CLOSE = 2;

/** Until when it isn't frightened by anyone, and until when others don't set it off. */
const braveUntil = new WeakMap<Animal, number>();
const calmUntil = new WeakMap<Animal, number>();

/** Whether this player comes at it so fast, and so near, that it is afraid. */
function isFrightening({ x, z, speed }: Player, { place }: Animal, { temper }: Around) {
  const far = apart({ x, z }, place) || 1;
  const comes = ((place.x - x) * speed.x + (place.z - z) * speed.z) / far;
  // Someone who has caught up with it doesn't chase it any more. It just makes room for them.
  if (far < temper.asideMetres) return false;
  return far < (comes - temper.calmMetresPerSecond) * temper.startleSeconds;
}

/** The player that it is afraid of now: one that comes at it, or that the others run from. */
function whomItFears(animal: Animal, around: Around): Player | undefined {
  const { players, alarms, now, seconds, temper, chance } = around;
  if (now < (braveUntil.get(animal) ?? 0)) return undefined;
  const own = players.find((player) => isFrightening(player, animal, around));
  if (own || now < (calmUntil.get(animal) ?? 0)) return own;
  const others = players.find(
    (player) => alarms.includes(player.id) && apart(player, animal.place) < temper.fleeMetres,
  );
  // One after the other, and not all in the same moment.
  return others && chance() * temper.alarmSeconds < seconds ? others : undefined;
}

/** Runs from someone who runs at it, together with its group. Then it stops, looks back, and calms down. */
export const flee: Activity = {
  appeal: () => 0,
  isUrgent: (animal, around) => whomItFears(animal, around) !== undefined,
  begin(animal, start) {
    const { temper, chance, players } = start;
    const near = players.filter((one) => apart(one, animal.place) < temper.fleeMetres);
    let from = near.find((one) => isFrightening(one, animal, start)) ?? near[0];
    let runs = true;
    let ran = 0;
    let looks = 0;
    let way = animal.place.heading;
    let calm = about(temper.calmSeconds, chance);
    const fastest = animal.pace.runMetresPerSecond / animal.pace.walkMetresPerSecond;
    const share = Math.min(temper.fleeShare, fastest);

    const done = (now: number, isCaught = false) => {
      calmUntil.set(animal, now + temper.fleeSeconds);
      if (isCaught || ran >= temper.fleeSeconds) braveUntil.set(animal, now + temper.braveSeconds);
      return undefined;
    };
    return {
      get alarm() {
        return runs ? from?.id : undefined;
      },
      next({ place }, around, seconds) {
        from = around.players.find(({ id }) => id === from?.id);
        const again = around.players.find((one) => isFrightening(one, animal, around));
        if (again) [from, runs] = [again, true];
        if (!from || apart(from, place) > temper.fleeMetres) runs = false;
        if (ran >= temper.fleeSeconds) return done(around.now);
        if (from && apart(from, place) < temper.asideMetres) return done(around.now, true);
        if (runs) {
          ran += seconds;
          looks -= seconds;
          const ahead = { x: Math.sin(way), z: Math.cos(way) };
          if (looks <= 0 || around.footing.dryMetres(place, ahead, SEES_WATER) < SEES_WATER) {
            looks = LOOKS_EVERY;
            const best = wayOut(animal, around, way);
            if (best === undefined) return done(around.now);
            way = best;
          }
          const to = { x: place.x + Math.sin(way) * ONWARD, z: place.z + Math.cos(way) * ONWARD };
          const isCaught =
            from &&
            apart(from, place) < CLOSE * temper.asideMetres &&
            Math.hypot(from.speed.x, from.speed.z) > share * animal.pace.walkMetresPerSecond;
          return { to, share: isCaught ? Math.min(1, share) : share, briskness: temper.briskness };
        }
        calm -= seconds;
        if (calm <= 0) return done(around.now);
        return from ? { ...STANDS, mind: { watches: from.id } } : STANDS;
      },
    };
  },
};
