import { type Pace, type Place, walk } from '@terrain/shared/movement/walk.ts';
import type {
  Step,
  StepsMessage,
  WelcomeMessage,
  WorldMessage,
} from '@terrain/shared/protocol/messages.ts';

export interface WorldSettings {
  ticksPerSecond: number;
  /** How many ticks of movement a player may catch up on after a network hiccup. */
  mostTicksToCatchUp: number;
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
}

const START: Place = { x: 0, z: 0, heading: 0 };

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
  join(place: Place = START): WelcomeMessage {
    const you = ++this.#lastId;
    this.#players.set(you, { place, waiting: [], confirmed: 0, allowance: 0 });
    return { type: 'welcome', you, tickSeconds: this.#tickSeconds, pace: this.#settings.pace };
  }

  joinAgain(_id: number): WelcomeMessage {
    return this.join();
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
    const { mostTicksToCatchUp, pace } = this.#settings;
    for (const player of this.#players.values()) {
      player.allowance = Math.min(player.allowance + 1, mostTicksToCatchUp);
      for (const step of player.waiting.splice(0, player.allowance)) {
        player.place = walk(player.place, step, pace, this.#tickSeconds);
        player.confirmed = step.number;
        player.allowance--;
      }
    }
  }

  /** The world as sent to one player. */
  seenBy(id: number): WorldMessage {
    return {
      type: 'world',
      tick: this.#tick,
      confirmed: this.#players.get(id)?.confirmed ?? 0,
      players: [...this.#players].map(([playerId, { place }]) => ({ id: playerId, ...place })),
    };
  }

  get #tickSeconds() {
    return 1 / this.#settings.ticksPerSecond;
  }
}
