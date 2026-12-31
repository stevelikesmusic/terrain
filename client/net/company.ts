import type { Design } from '@terrain/shared/design/format.ts';
import { type Moment, Past } from '@terrain/shared/movement/past.ts';
import { isRealPlace } from '@terrain/shared/movement/real-place.ts';
import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import type {
  Doing,
  Food,
  Friend,
  Seen,
  SeenAnimal,
  ServerMessage,
  StepsMessage,
  Water,
  WelcomeMessage,
} from '@terrain/shared/protocol/messages.ts';
import { bodiesSeen } from '@terrain/shared/protocol/seen-bodies.ts';
import type { Living } from '../creature/bodies.ts';
import { mindOf } from '../creature/doing.ts';
import { Follower } from './follower.ts';
import { ServerClock } from './server-clock.ts';
import { Walker } from './walker.ts';

/** Far more ticks than others are drawn behind. */
const MOST_REMEMBERED = 60;

type Followers = Map<number, Follower>;

/** Another player's creature, and the fruit it eats. */
export type LivingFriend = Living & Pick<Doing, 'fruit'>;

/** Everyone in the world, as this device sees them. Times are in seconds by this device's clock. */
export class Company {
  #welcome: WelcomeMessage | undefined;
  /** Until the first word about the world, everyone stays in the picture as they were. */
  #isNew = false;
  #you: Walker | undefined;
  /** How your own creature is, by the last word. */
  #own: { water: Water | undefined; food: Food | undefined; isWorn: boolean } | undefined;
  /** Which fruit is left on the plants that some is gone from. */
  #picked = new Map<number, readonly number[]>();
  /** The bites left of grass and leaves where some are gone, by source and number. */
  #bites: ReadonlyMap<string, number> = new Map();
  #others: Followers = new Map();
  /** What the others made, and what each of them does, by the last word. */
  #made = new Map<number, Omit<Friend, 'id'>>();
  #doing = new Map<number, Doing>();
  #animals: Followers = new Map();
  /** What each animal does with its head, by the last word. */
  #minds = new Map<number, Partial<SeenAnimal>>();
  /** What each animal looks like. */
  #looks = new Map<number, Design>();
  /** Where the animals and the other players were in the last moments, to go round them where they are seen. */
  #past = new Past(MOST_REMEMBERED);
  #clock = new ServerClock();

  hear(message: ServerMessage, now: number) {
    if (message.type === 'welcome') {
      this.#welcome = message;
      this.#isNew = true;
      this.#own = undefined;
      this.#picked.clear();
      return;
    }
    if (!this.#welcome) return;
    if (message.type === 'friend') {
      this.#meet(this.#welcome, message);
      return;
    }
    if (this.#isNew) {
      // The server may have started anew, so nothing from before counts.
      this.#isNew = false;
      this.#you = undefined;
      this.#others = new Map();
      this.#made = new Map(this.#welcome.friends?.map((friend) => [friend.id, friend]));
      this.#animals = new Map();
      this.#looks = looksIn(this.#welcome);
      this.#past = new Past(MOST_REMEMBERED);
      this.#clock = new ServerClock();
    }
    const { you, pace, tickSeconds } = this.#welcome;
    const seconds = message.tick * tickSeconds;
    this.#clock.hear(seconds, now);
    const { water, food } = message;
    this.#own = { water, food, isWorn: (message.slowed?.share ?? 1) < 1 };
    this.#picked = new Map(message.picked);
    this.#bites = new Map(message.browsed?.map(([of, at, left]) => [`${of} ${at}`, left]));
    const own = message.players.find(({ id }) => id === you);
    if (own) {
      const { x, z, heading } = own;
      const place = { x, z, heading };
      if (message.slowed) this.#you?.slow(message.slowed);
      if (this.#you) this.#you.correct(place, message.confirmed, message.passing);
      else if (isRealPlace(place)) {
        this.#you = new Walker({ start: place, pace, tickSeconds });
        if (message.slowed) this.#you.slow(message.slowed);
        this.#you.correct(place, message.confirmed, message.passing);
      }
    }
    const others = message.players.filter((player) => player !== own);
    this.#others = followed(this.#others, others, seconds);
    this.#doing = new Map(others.map((other) => [other.id, other]));
    // Nobody comes back under the same number.
    for (const id of this.#made.keys()) if (!this.#others.has(id)) this.#made.delete(id);
    const { animals = [] } = message;
    this.#animals = followed(this.#animals, animals, seconds);
    this.#minds = new Map(animals.map((animal) => [animal.id, animal]));
    const made = [...this.#made].map(([id, friend]) => ({ ids: [id], ...friend }));
    const looks = this.#welcome.animals ?? [];
    this.#past.add(message.tick, bodiesSeen(looks, animals), bodiesSeen(made, others));
  }

  /** Until the first word about the world, everyone in the picture still has their number from before. */
  #meet(welcome: WelcomeMessage, friend: Friend) {
    if (this.#isNew) welcome.friends = [...(welcome.friends ?? []), friend];
    else this.#made.set(friend.id, friend);
  }

  /**
   * Lets time pass until now, while the player pushes this way. Returns a message for the server when there is something
   * to say. Without a time, the player sees the others as they were last heard of.
   */
  pass(seconds: number, push: Push, now?: number): StepsMessage | undefined {
    return this.#isNew ? undefined : this.#you?.pass(seconds, push, this.#seenOthers(now));
  }

  /** The player wants to eat or drink here, so they don't step out of a friend they are in. */
  stay() {
    this.#you?.stay();
  }

  /** The tick that is nearest to what is drawn now. */
  #seenOthers(now: number | undefined): Moment | undefined {
    if (now === undefined || !this.#welcome) return this.#past.at();
    return this.#past.at(Math.round(this.#drawnSeconds(now) / this.#welcome.tickSeconds));
  }

  /** The numbers of the fruit that is left on this plant, or undefined when nothing is picked from it. */
  fruitLeft(plant: number): readonly number[] | undefined {
    return this.#picked.get(plant);
  }

  /** The bites left of grass and leaves where some are gone. */
  bites(): ReadonlyMap<string, number> {
    return this.#bites;
  }

  /** The body that you are in the world as, once the server has said. */
  body() {
    return this.#welcome?.type === 'welcome' ? this.#welcome.creature : undefined;
  }

  /** What your own creature needs, once the server has said, and how far it reaches for water and food. */
  needs() {
    if (!this.#own) return undefined;
    const { drinkReach: reach, drinkSeconds, eatReach, mouthTop } = this.#welcome as WelcomeMessage;
    return {
      ...this.#own,
      reach,
      drinkSeconds,
      eatReach,
      mouthTop,
      lastStep: this.#you?.lastStep ?? 0,
    };
  }

  /** Where the player's own creature is, once the server has said so. */
  you(): Place | undefined {
    return this.#you?.shown();
  }

  /** Where all other players are, by their number in the world. */
  others(now: number): Map<number, Place> {
    return this.#placesOf(this.#others, now);
  }

  /** The other players' creatures, by their number in the world. One that is not known yet is left out. */
  friends(now: number): Map<number, LivingFriend> {
    const all = new Map<number, LivingFriend>();
    for (const [id, place] of this.others(now)) {
      const { creature } = this.#made.get(id) ?? {};
      const doing = this.#doing.get(id) ?? {};
      if (creature)
        all.set(id, {
          place,
          creature,
          isPlayer: true,
          mind: mindOf(doing, place, creature),
          ...(doing.fruit && { fruit: doing.fruit }),
        });
    }
    return all;
  }

  /** Where the animals are and what they look like, by their number in the world. */
  animals(now: number): Map<number, Living> {
    const all = new Map<number, Living>();
    const you = this.you();
    const friends: Map<number | undefined, Place> = this.others(now);
    for (const [id, place] of this.#placesOf(this.#animals, now)) {
      const creature = this.#looks.get(id);
      const { eats, watches } = this.#minds.get(id) ?? {};
      // It looks at where this device draws them.
      const watched = watches === this.#welcome?.you ? you : friends.get(watches);
      const mind = (eats || watched) && { eats, watches: watched };
      if (creature) all.set(id, { place, creature, ...(mind && { mind }) });
    }
    return all;
  }

  #placesOf(followers: Followers, now: number) {
    const places = new Map<number, Place>();
    const then = this.#drawnSeconds(now);
    for (const [id, follower] of followers) {
      const place = follower.at(then);
      if (place) places.set(id, place);
    }
    return places;
  }

  /** The time on the server at which everyone else is drawn now. */
  #drawnSeconds(now: number) {
    return this.serverSeconds(now) - (this.#welcome?.friendsBehindSeconds ?? 0);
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
