import type { Design } from '@terrain/shared/design/format.ts';
import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import type {
  Seen,
  ServerMessage,
  StepsMessage,
  WelcomeMessage,
} from '@terrain/shared/protocol/messages.ts';
import type { Living } from '../creature/bodies.ts';
import { Follower } from './follower.ts';
import { ServerClock } from './server-clock.ts';
import { Walker } from './walker.ts';

type Followers = Map<number, Follower>;

/** Everyone in the world, as this device sees them. Times are in seconds by this device's clock. */
export class Company {
  #welcome: WelcomeMessage | undefined;
  /** Until the first word about the world, everyone stays in the picture as they were. */
  #isNew = false;
  #you: Walker | undefined;
  #others: Followers = new Map();
  #animals: Followers = new Map();
  /** What each animal looks like. */
  #looks = new Map<number, Design>();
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
      this.#animals = new Map();
      this.#looks = looksIn(this.#welcome);
      this.#clock = new ServerClock();
    }
    const { you, pace, tickSeconds } = this.#welcome;
    const seconds = message.tick * tickSeconds;
    this.#clock.hear(seconds, now);
    const own = message.players.find(({ id }) => id === you);
    if (own) {
      const { id, ...place } = own;
      if (this.#you) this.#you.correct(place, message.confirmed);
      else this.#you = new Walker({ start: place, pace, tickSeconds });
    }
    const others = message.players.filter((player) => player !== own);
    this.#others = followed(this.#others, others, seconds);
    this.#animals = followed(this.#animals, message.animals ?? [], seconds);
  }

  /** Lets time pass while the player pushes this way. Returns a message for the server when there is something to say. */
  pass(seconds: number, push: Push): StepsMessage | undefined {
    return this.#isNew ? undefined : this.#you?.pass(seconds, push);
  }

  /** Where the player's own creature is, once the server has said so. */
  you(): Place | undefined {
    return this.#you?.shown();
  }

  /** Where all other players are, by their number in the world. */
  others(now: number): Map<number, Place> {
    return this.#placesOf(this.#others, now);
  }

  /** Where the animals are and what they look like, by their number in the world. */
  animals(now: number): Map<number, Living> {
    const all = new Map<number, Living>();
    for (const [id, place] of this.#placesOf(this.#animals, now)) {
      const creature = this.#looks.get(id);
      if (creature) all.set(id, { place, creature });
    }
    return all;
  }

  #placesOf(followers: Followers, now: number) {
    const places = new Map<number, Place>();
    const then = this.serverSeconds(now) - (this.#welcome?.friendsBehindSeconds ?? 0);
    for (const [id, follower] of followers) {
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

/** Those who are here now, each going on from where they were known to be. */
function followed(known: Followers, seen: readonly Seen[], seconds: number): Followers {
  return new Map(
    seen.map(({ id, ...place }) => {
      const follower = known.get(id) ?? new Follower();
      follower.add(seconds, place);
      return [id, follower];
    }),
  );
}

const looksIn = ({ animals = [] }: WelcomeMessage) =>
  new Map(animals.flatMap(({ ids, creature }) => ids.map((id) => [id, creature] as const)));
