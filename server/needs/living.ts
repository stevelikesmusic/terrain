import type { Design } from '@terrain/shared/design/format.ts';
import { sizeOf } from '@terrain/shared/movement/body-size.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { waterInReach } from '@terrain/shared/movement/water-in-reach.ts';
import type { Doing, Food, Water, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import type { Helping } from './foods.ts';
import { FruitPlants } from './fruit-plants.ts';
import { FED, hungerOf, type SavedFood } from './hunger.ts';
import type { PickedFruit } from './larder.ts';
import { Taking, type Whereabouts } from './taking.ts';
import { FULL, type SavedWater, thirstOf } from './thirst.ts';

export type { SavedFood } from './hunger.ts';
export type { PickedFruit } from './larder.ts';
export type { SavedWater } from './thirst.ts';

interface Creature {
  thirst: ReturnType<typeof thirstOf>;
  water: SavedWater;
  drinking: Taking<true>;
  drinkReach: number;
  hunger: ReturnType<typeof hungerOf>;
  food: SavedFood;
  eating: Taking<Helping>;
  eatReach: number;
  /** Where it was a moment ago, to tell whether it moves. */
  was?: Place;
}

const thousandth = (share: number) => Math.round(share * 1000) / 1000;

/**
 * What everyone who is playing needs, by their number in the world. Time passes only for those who are here, though
 * fruit grows back all the while. Warmth is to stand beside thirst and hunger.
 */
export class Living {
  readonly #tuning: Tuning;
  readonly #foods: FruitPlants;
  readonly #creatures = new Map<number, Creature>();

  constructor(tuning: Tuning, now: () => number = Date.now) {
    this.#tuning = tuning;
    this.#foods = new FruitPlants(tuning, now);
  }

  /**
   * Takes a creature in, with what was saved of it. One who is here already keeps what it has, whatever its body is now,
   * and forgets what it asked for, since a new connection counts its steps anew.
   */
  join(id: number, design: Design, water: SavedWater = FULL, food: SavedFood = FED) {
    const here = this.#creatures.get(id);
    const { ahead, room } = sizeOf(design, this.#tuning.trunks);
    const { drinking, eating } = this.#tuning;
    const drinkReach = ahead + room + drinking.reachMetres;
    const eatReach = ahead + room + eating.reachMetres;
    const creature: Creature = {
      thirst: thirstOf(design, this.#tuning),
      water: here?.water ?? water,
      drinking: new Taking({
        ...drinking,
        find: (place) => waterInReach(place, drinkReach) || undefined,
      }),
      drinkReach,
      hunger: hungerOf(design, this.#tuning),
      food: here?.food ?? food,
      eating: new Taking({
        ...eating,
        find: (place) =>
          creature.hunger.isFull(creature.food)
            ? undefined
            : this.#foods.find(place, eatReach, (helping) => this.#isHeld(helping)),
      }),
      eatReach,
    };
    this.#creatures.set(id, creature);
  }

  /** Whether someone has their mouth on it. Once they stop, or leave, it is free again. */
  #isHeld({ at, part }: Helping): boolean {
    return [...this.#creatures.values()].some(
      ({ eating }) => eating.target?.at === at && eating.target.part === part,
    );
  }

  /** The fruit that is picked, to be saved. */
  pickedFruit(): PickedFruit[] {
    return this.#foods.gone();
  }

  restore(saved: readonly PickedFruit[]) {
    this.#foods.restore(saved);
  }

  leave(id: number) {
    this.#creatures.delete(id);
  }

  /** A creature has one mouth, so asking for a drink ends a meal, and the other way round. */
  drink(id: number, after: number) {
    const creature = this.#creatures.get(id);
    creature?.eating.stop();
    creature?.drinking.ask(after);
  }

  eat(id: number, after: number) {
    const creature = this.#creatures.get(id);
    creature?.drinking.stop();
    creature?.eating.ask(after);
  }

  /** Lets time pass for everyone. */
  tick(seconds: number, whereIs: (id: number) => Whereabouts | undefined) {
    for (const [id, creature] of this.#creatures) {
      const at = whereIs(id);
      if (!at) continue;
      const { was, thirst, hunger } = creature;
      const isMoving = !!was && (was.x !== at.place.x || was.z !== at.place.z);
      creature.was = at.place;
      creature.water = thirst.after(creature.water, seconds);
      creature.food = hunger.after(creature.food, seconds, isMoving);
      if (creature.drinking.pass(seconds, at)) creature.water = thirst.afterDrink(creature.water);
      const from = creature.eating.pass(seconds, at);
      const bite = from === undefined ? undefined : this.#foods.take(from);
      if (bite) creature.food = hunger.afterMeal(creature.food, bite);
    }
  }

  /** Share of its speed that this creature keeps: hunger and thirst slow it no more than the worse of the two. */
  paceShare(id: number): number {
    const creature = this.#creatures.get(id);
    if (!creature) return 1;
    const { thirst, water, hunger, food } = creature;
    return Math.min(thirst.paceShare(water), hunger.paceShare(food));
  }

  /** How long a drink takes. */
  get drinkSeconds(): number {
    return this.#tuning.drinking.seconds;
  }

  /** How long it takes to eat one fruit. */
  get eatSeconds(): number {
    return this.#tuning.eating.seconds;
  }

  /** How far in front of the middle of this creature water may be for it to drink. */
  reachOf(id: number): number {
    return this.#creatures.get(id)?.drinkReach ?? 0;
  }

  /** The same for a plant to eat from. */
  eatReachOf(id: number): number {
    return this.#creatures.get(id)?.eatReach ?? 0;
  }

  saved(id: number): SavedWater | undefined {
    return this.#creatures.get(id)?.water;
  }

  savedFood(id: number): SavedFood | undefined {
    return this.#creatures.get(id)?.food;
  }

  /** What everyone else can see this creature do. */
  doing(id: number): Doing {
    const creature = this.#creatures.get(id);
    if (!creature) return {};
    const { drinking, eating } = creature;
    const { target } = eating;
    return {
      ...((drinking.target || target) && { eats: true }),
      ...(target && { fruit: { plant: target.at, fruit: target.part } }),
      ...(this.paceShare(id) < 1 && { droops: true }),
    };
  }

  /** What this creature's own device is told. */
  seen(id: number): Pick<WorldMessage, 'water' | 'food' | 'picked'> {
    const creature = this.#creatures.get(id);
    if (!creature) return {};
    const { thirst, water, drinking } = creature;
    const picked = this.#foods.picked();
    return {
      water: {
        left: thousandth(water.share),
        low: thirst.isLow(water),
        drinking: drinking.target === true,
      } satisfies Water,
      food: this.#foodSeen(creature),
      ...(picked.length > 0 && { picked }),
    };
  }

  #foodSeen({ hunger, food, eating }: Creature): Food {
    return {
      left: thousandth(hunger.left(food)),
      low: hunger.isLow(food),
      full: hunger.isFull(food),
      ...(eating.target && { eating: eating.target.at, fruit: eating.target.part }),
    };
  }
}
