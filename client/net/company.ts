import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import type {
  ServerMessage,
  StepsMessage,
  WelcomeMessage,
} from '@terrain/shared/protocol/messages.ts';
import { Follower } from './follower.ts';
import { ServerClock } from './server-clock.ts';
import { Walker } from './walker.ts';

/** Everyone in the world, as this device sees them. Times are in seconds by this device's clock. */
export class Company {
  #welcome: WelcomeMessage | undefined;
  /** Until the first word about the world, everyone stays in the picture as they were. */
  #isNew = false;
  #you: Walker | undefined;
  #others = new Map<number, Follower>();
  #clock = new ServerClock();

  hear(message: ServerMessage, now: number) {
    if (message.type === 'welcome') {
      this.#welcome = message;
      this.#isNew = true;
      return;
    }
    if (!this.#welcome) return;
    if (this.#isNew) {
      // The server may have started anew, so nothing from before counts.
      this.#isNew = false;
      this.#you = undefined;
      this.#others = new Map();
      this.#clock = new ServerClock();
    }
    const { you, pace, tickSeconds } = this.#welcome;
    const seconds = message.tick * tickSeconds;
    this.#clock.hear(seconds, now);
    const others = new Map<number, Follower>();
    for (const { id, ...place } of message.players) {
      if (id !== you) {
        const follower = this.#others.get(id) ?? new Follower();
        follower.add(seconds, place);
        others.set(id, follower);
      } else if (this.#you) this.#you.correct(place, message.confirmed);
      else this.#you = new Walker({ start: place, pace, tickSeconds });
    }
    this.#others = others;
  }

  /** Lets time pass while the player pushes this way. Returns a message for the server when there is something to say. */
  pass(seconds: number, push: Push): StepsMessage | undefined {
    return this.#isNew ? undefined : this.#you?.pass(seconds, push);
  }

  /** Where the player's own creature is, once the server has said so. */
  you(): Place | undefined {
    return this.#you?.shown();
  }

  /** Where everyone else is, by their number in the world. */
  others(now: number): Map<number, Place> {
    const places = new Map<number, Place>();
    const then = this.serverSeconds(now) - (this.#welcome?.friendsBehindSeconds ?? 0);
    for (const [id, follower] of this.#others) {
      const place = follower.at(then);
      if (place) places.set(id, place);
    }
    return places;
  }

  /** How long the server's days are. Undefined until its time is known too. */
  sky(): WelcomeMessage['sky'] | undefined {
    return this.#clock.knows ? this.#welcome?.sky : undefined;
  }

  /** The time on the server, which is the same for everyone. */
  serverSeconds(now: number): number {
    return this.#clock.at(now);
  }
}
