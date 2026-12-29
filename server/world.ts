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
  pace: Pace;
}

interface Player {
  place: Place;
  /** Asked for but not yet taken, oldest first. */
  waiting: Step[];
  /** The last step dealt with, taken or given up. */
  confirmed: number;
  /** How many steps this player may take now. Time earns them, so sending faster never moves faster. */
  allowance: number;
  /** For how many ticks on end a step was left waiting. */
  ticksWithSpare: number;
  /** Friends see the player this far from the real place, less and less over these ticks. */
  easing: { x: number; z: number; ticks: number };
}

const START: Place = { x: 0, z: 0, heading: 0 };
const AT_EASE = { x: 0, z: 0, ticks: 0 };

/** Everyone in one terrain. It alone decides where they are; devices only ask to move. */
export class World {
  readonly #settings: WorldSettings;
  readonly #players = new Map<number, Player>();
  #lastId = 0;
  #tick = 0;

  constructor(settings: WorldSettings) {
    this.#settings = settings;
  }

  /** Adds a player, where they were last time if that is known. */
  join(place: Place = START): PlaceInWorld {
    const you = ++this.#lastId;
    // A creature saved outside, perhaps when the valley had no edge, comes back.
    const within = inside(place, this.#settings.pace);
    this.#players.set(you, {
      place: within,
      waiting: [],
      confirmed: 0,
      allowance: 0,
      ticksWithSpare: 0,
      easing: AT_EASE,
    });
    return this.#welcome(you);
  }

  /** Welcomes a player who is still here on a new connection, which counts its steps from 1. */
  joinAgain(id: number): PlaceInWorld {
    const player = this.#players.get(id);
    if (!player) throw new Error('Nobody by that number is here');
    // The allowance stays as it was, or joining again and again would be a way to move faster.
    player.waiting = [];
    player.confirmed = 0;
    return this.#welcome(id);
  }

  leave(id: number) {
    this.#players.delete(id);
  }

  placeOf(id: number): Place | undefined {
    return this.#players.get(id)?.place;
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

  /** Moves everyone on by one tick. */
  tick() {
    this.#tick++;
    const { mostTicksToCatchUp, stepsKeptWaiting } = this.#settings;
    for (const player of this.#players.values()) {
      player.allowance = Math.min(player.allowance + 1, mostTicksToCatchUp);
      const due = Math.max(1, player.waiting.length - stepsKeptWaiting);
      this.#take(player, Math.min(due, player.allowance));
      this.#waitLess(player);
    }
  }

  #take(player: Player, steps: number) {
    for (const step of player.waiting.splice(0, steps)) {
      player.place = walk(player.place, step, this.#settings.pace, this.#tickSeconds);
      player.confirmed = step.number;
      player.allowance--;
    }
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
      confirmed: this.#players.get(id)?.confirmed ?? 0,
      players: [...this.#players].map(([playerId, player]) => ({
        id: playerId,
        // Their own device compares the place with its own steps, so it has to be exact.
        ...(playerId === id ? player.place : this.#eased(player)),
      })),
    };
  }

  #eased({ place, easing }: Player): Place {
    const left = easing.ticks / this.#ticksToWaitLess;
    return { ...place, x: place.x + easing.x * left, z: place.z + easing.z * left };
  }

  #welcome(you: number): PlaceInWorld {
    return { type: 'welcome', you, tickSeconds: this.#tickSeconds, pace: this.#settings.pace };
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
