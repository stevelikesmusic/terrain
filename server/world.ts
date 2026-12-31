import type { Body } from '@terrain/shared/movement/bodies-apart.ts';
import { NO_SIZE } from '@terrain/shared/movement/body-size.ts';
import { type Growth, GROWN, paceAtSize, sizeAt } from '@terrain/shared/movement/growing.ts';
import { isRealPlace } from '@terrain/shared/movement/real-place.ts';
import { paceAt, type Slowing, UNSLOWED } from '@terrain/shared/movement/slowed.ts';
import { inside, type Pace, type Place, walk } from '@terrain/shared/movement/walk.ts';
import type {
  PlaceInWorld,
  Step,
  StepsMessage,
  WorldMessage,
} from '@terrain/shared/protocol/messages.ts';

export interface WorldSettings {
  ticksPerSecond: number;
  /** How many ticks of movement a player may catch up on after a network hiccup. */
  mostTicksToCatchUp: number;
  /**
   * How many steps may wait for the next ticks. When steps arrive unevenly, taking them at once would make the player
   * stop and jump for everyone else.
   */
  stepsKeptWaiting: number;
  /** After this long in which a step always waited, the network is even again, and one step fewer waits. */
  waitsLessAfterSeconds: number;
  /** For whoever joins without a pace of their own. */
  pace: Pace;
  /** Those who players have to go round, where they were at this tick, or are now. */
  bodiesAt?: (tick: number | undefined) => readonly Body[];
  /** Told when a player would have ended up nowhere, which is a mistake in the game. They stay where they were. */
  onLost?: () => void;
}

interface Player {
  place: Place;
  /** How fast their creature is once it is grown. */
  pace: Pace;
  /** Asked for but not yet taken, oldest first. */
  waiting: Step[];
  /** The last step dealt with, taken or given up. */
  confirmed: number;
  /** How many steps this player may take now. Time earns them, so sending faster never moves faster. */
  allowance: number;
  /** For how many ticks on end a step was left waiting. */
  ticksWithSpare: number;
  /** Once hunger or thirst has changed how fast they go. */
  slowed?: Slowing;
  /** Unless they were grown when they joined. */
  growth?: Growth;
  /** For how many ticks they have taken no step. */
  ticksStill: number;
  /** Friends see the player this far from the real place, less and less over these ticks. */
  easing: { x: number; z: number; ticks: number };
}

const START: Place = { x: 0, z: 0, heading: 0 };
const AT_EASE = { x: 0, z: 0, ticks: 0 };

/** A size that holds from the first step on. */
const atOnce = (size: number): Growth => ({ size, before: size, from: 0 });
const sizeNow = ({ growth = GROWN, confirmed }: Player) => sizeAt(growth, confirmed);
/** How the creature of this player gets about at its size when it takes this step. */
const bodyAt = ({ pace, growth = GROWN }: Player, step: number) =>
  paceAtSize(pace, sizeAt(growth, step));
const bodyNow = (player: Player) => bodyAt(player, player.confirmed);

/** Everyone in one terrain. It alone decides where they are; devices only ask to move. */
export class World {
  readonly #settings: WorldSettings;
  readonly #players = new Map<number, Player>();
  #lastId = 0;
  #tick = 0;

  constructor(settings: WorldSettings) {
    this.#settings = settings;
  }

  /**
   * Adds a player where they were last time, if that is known. `pace` is that of their creature once it is grown, and
   * `size` the share of its adult length that it has now.
   */
  join(place: Place = START, pace: Pace = this.#settings.pace, size = 1): PlaceInWorld {
    const you = ++this.#lastId;
    // A creature saved outside, perhaps when the valley had no edge, comes back.
    const within = inside(this.#orElse(place, START), paceAtSize(pace, size));
    this.#players.set(you, {
      place: within,
      pace,
      waiting: [],
      confirmed: 0,
      allowance: 0,
      ticksWithSpare: 0,
      ...(size < 1 && { growth: { size, before: size, from: 0 } }),
      ticksStill: 0,
      easing: AT_EASE,
    });
    return this.#welcome(you, pace);
  }

  /** Welcomes a player who is still here on a new connection, which counts its steps from 1. Their creature may be another. */
  joinAgain(id: number, pace?: Pace): PlaceInWorld {
    const player = this.#players.get(id);
    if (!player) throw new Error('Nobody by that number is here');
    // The allowance stays as it was, or joining again and again would be a way to move faster.
    player.waiting = [];
    player.confirmed = 0;
    player.pace = pace ?? player.pace;
    // Steps are counted anew, so what was announced holds at once.
    if (player.slowed)
      player.slowed = { share: player.slowed.share, before: player.slowed.share, from: 0 };
    if (player.growth) player.growth = atOnce(player.growth.size);
    // A creature that was made wider may now reach into the trunk beside it.
    player.place = inside(player.place, bodyNow(player));
    return this.#welcome(id, player.pace);
  }

  leave(id: number) {
    this.#players.delete(id);
  }

  placeOf(id: number): Place | undefined {
    return this.#players.get(id)?.place;
  }

  /** The last of this player's steps that has been dealt with. */
  confirmedOf(id: number): number {
    return this.#players.get(id)?.confirmed ?? 0;
  }

  /**
   * From now on this creature keeps this share of its speed. It starts a little ahead of the steps that have arrived,
   * so that its device hears of it before taking those steps.
   */
  slow(id: number, share: number) {
    const player = this.#players.get(id);
    if (!player) return;
    const slowed = player.slowed ?? UNSLOWED;
    if (share === slowed.share) return;
    const arrived = player.waiting.at(-1)?.number ?? player.confirmed;
    player.slowed = {
      share,
      before: arrived + 1 >= slowed.from ? slowed.share : slowed.before,
      from: arrived + this.#settings.ticksPerSecond,
    };
  }

  /**
   * From now on this creature has this share of its adult length. As with `slow`, that holds from a step that is still to
   * come. Someone who stands still has no steps under way, so there it holds at once.
   */
  grow(id: number, size: number) {
    const player = this.#players.get(id);
    const growth = player?.growth ?? GROWN;
    if (!player || size === growth.size) return;
    const { ticksPerSecond } = this.#settings;
    if (player.ticksStill >= ticksPerSecond) {
      player.growth = atOnce(size);
      // It may now reach into the trunk beside it.
      player.place = inside(player.place, bodyNow(player));
      return;
    }
    const arrived = player.waiting.at(-1)?.number ?? player.confirmed;
    // One change at a time, or a creature that grows fast would always be about to.
    if (arrived + 1 < growth.from) return;
    player.growth = { size, before: growth.size, from: arrived + ticksPerSecond };
  }

  /** The ground that all players take up now. */
  bodies(): Body[] {
    return [...this.#players.values()].map((player) => ({
      ...player.place,
      ...(bodyNow(player).size ?? NO_SIZE),
    }));
  }

  /** The same with their numbers, for those who tell players apart. */
  numberedBodies(): (Body & { id: number })[] {
    const bodies = this.bodies();
    return [...this.#players.keys()].map((id, i) => ({ id, ...(bodies[i] as Body) }));
  }

  receive(id: number, { steps }: StepsMessage) {
    const player = this.#players.get(id);
    if (!player) return;
    for (const step of steps) {
      const last = player.waiting.at(-1)?.number ?? player.confirmed;
      if (step.number > last) player.waiting.push(step);
    }
    // Steps that could never be caught up on are given up, or every later step would wait behind them.
    const tooMany = player.waiting.length - this.#settings.mostTicksToCatchUp;
    const givenUp = player.waiting.splice(0, Math.max(0, tooMany)).at(-1);
    if (givenUp) player.confirmed = givenUp.number;
  }

  /** The number of the last tick. */
  get now(): number {
    return this.#tick;
  }

  /** Moves everyone on by one tick. */
  tick() {
    this.#tick++;
    const { mostTicksToCatchUp, stepsKeptWaiting } = this.#settings;
    for (const player of this.#players.values()) {
      player.allowance = Math.min(player.allowance + 1, mostTicksToCatchUp);
      const due = Math.max(1, player.waiting.length - stepsKeptWaiting);
      const { x, z } = player.place;
      player.ticksStill = player.waiting.length > 0 ? 0 : player.ticksStill + 1;
      this.#take(player, Math.min(due, player.allowance));
      // What is left of the easing is at most one step. A tick in which the player goes nowhere has room for it, and
      // spread any longer it would show friends a creature that stands and yet slides.
      if (player.place.x === x && player.place.z === z) player.easing = AT_EASE;
      this.#waitLess(player);
    }
  }

  #take(player: Player, steps: number) {
    for (const step of player.waiting.splice(0, steps)) {
      const bodies = this.#settings.bodiesAt?.(step.sees);
      const pace = paceAt(bodyAt(player, step.number), player.slowed ?? UNSLOWED, step.number);
      const next = walk(player.place, step, pace, this.#tickSeconds, bodies);
      player.place = this.#orElse(next, player.place);
      player.confirmed = step.number;
      player.allowance--;
    }
  }

  /** This place, or the other one if it is nowhere. */
  #orElse(place: Place, other: Place): Place {
    if (isRealPlace(place)) return place;
    this.#settings.onLost?.();
    return other;
  }

  /**
   * Steps that wait after a hiccup would go on waiting for as long as the player keeps moving, and friends would see
   * them late. So one more is taken now and then, and friends see the way it led spread over the time until the next.
   */
  #waitLess(player: Player) {
    if (player.easing.ticks > 0)
      player.easing = { ...player.easing, ticks: player.easing.ticks - 1 };
    player.ticksWithSpare = player.waiting.length > 0 ? player.ticksWithSpare + 1 : 0;
    if (player.ticksWithSpare < this.#ticksToWaitLess || player.allowance < 1) return;
    const { x, z } = player.place;
    this.#take(player, 1);
    player.ticksWithSpare = 0;
    player.easing = {
      x: x - player.place.x,
      z: z - player.place.z,
      ticks: this.#ticksToWaitLess,
    };
  }

  /** The world as sent to one player. */
  seenBy(id: number): WorldMessage {
    return {
      type: 'world',
      tick: this.#tick,
      confirmed: this.confirmedOf(id),
      ...this.#changesOf(id),
      players: [...this.#players].map(([playerId, player]) => ({
        id: playerId,
        // Their own device compares the place with its own steps, so it has to be exact.
        ...(playerId === id ? player.place : this.#eased(player)),
        ...(sizeNow(player) < 1 && { size: sizeNow(player) }),
      })),
    };
  }

  #changesOf(id: number) {
    const { slowed, growth } = this.#players.get(id) ?? {};
    return { ...(slowed && { slowed }), ...(growth && { growth }) };
  }

  #eased({ place, easing }: Player): Place {
    const left = easing.ticks / this.#ticksToWaitLess;
    return { ...place, x: place.x + easing.x * left, z: place.z + easing.z * left };
  }

  #welcome(you: number, pace: Pace): PlaceInWorld {
    return { type: 'welcome', you, tickSeconds: this.#tickSeconds, pace };
  }

  get #ticksToWaitLess() {
    return Math.max(
      1,
      Math.round(this.#settings.waitsLessAfterSeconds * this.#settings.ticksPerSecond),
    );
  }

  get #tickSeconds() {
    return 1 / this.#settings.ticksPerSecond;
  }
}
