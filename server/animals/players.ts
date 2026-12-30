import type { Spot } from './animal.ts';

/** A player as animals know them. */
export interface Player extends Spot {
  id: number;
  /** How fast they go, in metres a second to the east and to the south. */
  speed: Spot;
  /** For how many seconds they have stood still. */
  stillFor: number;
}

/** Steps of players arrive unevenly, so their speed is a mean over about this long. */
const OVER_SECONDS = 0.3;
/** After a hiccup, many steps of a player can come at once. No body is faster than this. */
const FASTEST = 14;

/** Remembers where the players were, to tell how they move. */
export class Players {
  readonly #stillBelow: number;
  #known = new Map<number, Player>();

  constructor(stillBelow: number) {
    this.#stillBelow = stillBelow;
  }

  /** The same players, with how they moved up to now. */
  see<T extends Spot & { id: number }>(players: readonly T[], seconds: number): (T & Player)[] {
    const all = players.map((player) => ({ ...player, ...this.#moves(player, seconds) }));
    this.#known = new Map(all.map((one) => [one.id, one]));
    return all;
  }

  #moves({ id, x, z }: Spot & { id: number }, seconds: number) {
    const before = this.#known.get(id);
    if (!before) return { speed: { x: 0, z: 0 }, stillFor: 0 };
    const [east, south] = [(x - before.x) / seconds, (z - before.z) / seconds];
    const slower = Math.min(1, FASTEST / (Math.hypot(east, south) || 1));
    const share = Math.min(1, seconds / OVER_SECONDS);
    const speed = {
      x: before.speed.x + (east * slower - before.speed.x) * share,
      z: before.speed.z + (south * slower - before.speed.z) * share,
    };
    const isStill = Math.hypot(speed.x, speed.z) < this.#stillBelow;
    return { speed, stillFor: isStill ? before.stillFor + seconds : 0 };
  }
}
