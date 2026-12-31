import type { Design } from '@terrain/shared/design/format.ts';
import { sizeOf } from '@terrain/shared/movement/body-size.ts';
import type { Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import { mouthAhead } from '@terrain/shared/movement/mouth-ahead.ts';
import { mouthTop } from '@terrain/shared/movement/mouth-top.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { waterInReach } from '@terrain/shared/movement/water-in-reach.ts';
import type { Doing, Food, Water, WorldMessage } from '@terrain/shared/protocol/messages.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { type BrowseSource, isWithin } from '@terrain/shared/world/browse.ts';
import type { Browse, BrowsedBite } from './browse.ts';
import { type Choice, choose } from './foods.ts';
import { FruitPlants } from './fruit-plants.ts';
import { grass } from './grass.ts';
import { FED, hungerOf, type SavedFood } from './hunger.ts';
import type { PickedFruit } from './larder.ts';
import { leafyPlants } from './leafy-plants.ts';
import { Taking, type Whereabouts } from './taking.ts';
import { FULL, type SavedWater, thirstOf } from './thirst.ts';
import { treeLeaves } from './tree-leaves.ts';

export type { BrowsedBite } from './browse.ts';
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
  eating: Taking<Choice>;
  mouth: Mouth;
  /** Bites of grass or leaves since it was last asked to eat. */
  bites: number;
  /** Where it was a moment ago, to tell whether it moves. */
  was?: Place;
}

/** What is eaten off further away than this is not told of, in metres. */
const SEEN_METRES = 40;

const thousandth = (share: number) => Math.round(share * 1000) / 1000;

/**
 * What everyone who is playing needs, by their number in the world. Time passes only for those who are here, though
 * fruit grows back all the while. Warmth is to stand beside thirst and hunger.
 */
export class Living {
  readonly #tuning: Tuning;
  readonly #fruit: FruitPlants;
  /** The grass and the leaves, the best first. Fruit goes before them all. */
  readonly #browsing: readonly Browse[];
  readonly #creatures = new Map<number, Creature>();

  constructor(tuning: Tuning, now: () => number = Date.now) {
    this.#tuning = tuning;
    this.#fruit = new FruitPlants(tuning, now);
    const [tree, sapling] = treeLeaves(tuning, now) as [Browse, Browse];
    this.#browsing = [tree, sapling, ...leafyPlants(tuning, now), grass(tuning, now)];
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
    const mouth = { metres: eatReach, top: mouthTop(design), ahead: mouthAhead(design) };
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
        seconds: ({ from }) =>
          from === this.#fruit ? eating.seconds : this.#tuning.browsing.seconds,
        find: (place) => {
          const { hunger, food } = creature;
          if (hunger.isFull(food)) return undefined;
          creature.bites = 0;
          const browsing = hunger.isPeckish(food) ? this.#browsing : [];
          return choose([this.#fruit, ...browsing], place, mouth, this.#held());
        },
      }),
      mouth,
      bites: 0,
    };
    this.#creatures.set(id, creature);
  }

  /** What everyone has their mouth on. Once they stop, or leave, it is free again. */
  #held(): Choice[] {
    return [...this.#creatures.values()].flatMap(({ eating }) => eating.target ?? []);
  }

  /** The fruit that is picked, to be saved. */
  pickedFruit(): PickedFruit[] {
    return this.#fruit.gone();
  }

  restore(saved: readonly PickedFruit[]) {
    this.#fruit.restore(saved);
  }

  /** The bites of grass and leaves that are gone, to be saved. */
  browsed(): BrowsedBite[] {
    return this.#browsing.flatMap((source) => source.gone());
  }

  restoreBrowsed(saved: readonly BrowsedBite[]) {
    for (const source of this.#browsing) source.restore(saved);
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
      const done = creature.eating.pass(seconds, at);
      const bite = done?.from.take(done.helping);
      if (!done || !bite) continue;
      creature.food = hunger.afterMeal(creature.food, bite);
      this.#grazeOn(creature, done, at.place);
    }
  }

  /** One press goes on for a few bites of grass or leaves, until the creature has had enough. */
  #grazeOn(creature: Creature, { from }: Choice, place: Place) {
    if (from === this.#fruit || creature.hunger.isFull(creature.food)) return;
    if (++creature.bites >= this.#tuning.browsing.mostBites) return;
    const next = choose([from], place, creature.mouth, this.#held());
    if (next) creature.eating.goOn(next);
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
    return this.#creatures.get(id)?.mouth.metres ?? 0;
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
    const { eating: plant, fruit, browsing } = target?.from.seen(target.helping) ?? {};
    return {
      ...((drinking.target || target) && { eats: true }),
      ...(plant !== undefined && fruit !== undefined && { fruit: { plant, fruit } }),
      ...(browsing && { browsing }),
      ...(this.paceShare(id) < 1 && { droops: true }),
    };
  }

  /** How high this creature gets its mouth. */
  mouthTopOf(id: number): number {
    return this.#creatures.get(id)?.mouth.top ?? 0;
  }

  /** What this creature's own device is told. */
  seen(id: number): Pick<WorldMessage, 'water' | 'food' | 'picked' | 'browsed'> {
    const creature = this.#creatures.get(id);
    if (!creature) return {};
    const { thirst, water, drinking } = creature;
    const picked = this.#fruit.picked();
    const browsed = this.#eatenNear(creature.was);
    return {
      water: {
        left: thousandth(water.share),
        low: thirst.isLow(water),
        drinking: drinking.target === true,
      } satisfies Water,
      food: this.#foodSeen(creature),
      ...(picked.length > 0 && { picked }),
      ...(browsed.length > 0 && { browsed }),
    };
  }

  #eatenNear(place: Place | undefined): NonNullable<WorldMessage['browsed']> {
    if (!place) return [];
    return this.#browsing.flatMap((source) =>
      source
        .eaten()
        .filter(([at]) => isWithin(source.of, at, place, SEEN_METRES))
        .map(([at, left]) => [source.of, at, left] as [BrowseSource, number, number]),
    );
  }

  #foodSeen({ hunger, food, eating }: Creature): Food {
    return {
      left: thousandth(hunger.left(food)),
      low: hunger.isLow(food),
      full: hunger.isFull(food),
      ...(hunger.isPeckish(food) && { peckish: true }),
      ...eating.target?.from.seen(eating.target.helping),
    };
  }
}
