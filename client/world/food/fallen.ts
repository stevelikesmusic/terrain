/*
 * What becomes of a fruit that its eater can't reach: it drops to the ground to be eaten there. It is only how it is
 * drawn. For the rules, it is on its plant until the meal is over.
 */

export interface Meal {
  plant: number;
  /** Which of that plant's fruit. */
  fruit: number;
  /** Where on the ground its fruit goes. */
  spot: { x: number; z: number };
}

/** A fruit that is away from its place. */
export interface Loose extends Meal {
  /** How far it is from its place on the plant, at 0, to the ground, at 1. */
  fell: number;
  /** As a share of its own size. */
  size: number;
}

const SECONDS = { falls: 0.45, shrinks: 0.5, grows: 0.7 };

export function fallenFruit() {
  let now: (Meal & { down: number; fell: number; left: number }) | undefined;
  /**
   * Lets time pass. `down` is the meal whose fruit is on the ground, while there is one, and `isThere` says whether a
   * fruit is still on its plant.
   */
  return (
    seconds: number,
    down: Meal | undefined,
    isThere: (plant: number, fruit: number) => boolean,
  ): Loose | undefined => {
    const isAnother = now?.plant !== down?.plant || now?.fruit !== down?.fruit;
    if (down && (isAnother || (now?.left ?? 0) > 0)) now = { ...down, down: 0, fell: 0, left: 0 };
    if (!now) return undefined;
    const { plant, fruit, spot } = now;
    // It has been eaten.
    if (!isThere(plant, fruit)) now = undefined;
    else if (down) {
      now.down += seconds;
      // It falls ever faster.
      now.fell = Math.min(1, now.down / SECONDS.falls) ** 2;
      return { plant, fruit, spot, fell: now.fell, size: 1 };
    } else {
      // Nobody ate it: it shrinks away where it is, and then grows where it was.
      now.left += seconds;
      const growing = (now.left - SECONDS.shrinks) / SECONDS.grows;
      if (growing < 0)
        return { plant, fruit, spot, fell: now.fell, size: 1 - now.left / SECONDS.shrinks };
      if (growing < 1) return { plant, fruit, spot, fell: 0, size: growing };
      now = undefined;
    }
    return undefined;
  };
}

/** The same for all who eat at once. A fruit has one eater, so each is known by its plant and its number there. */
export function fallenFruits() {
  const all = new Map<string, ReturnType<typeof fallenFruit>>();
  const keyOf = ({ plant, fruit }: Meal) => `${plant} ${fruit}`;
  return (
    seconds: number,
    down: readonly Meal[],
    isThere: (plant: number, fruit: number) => boolean,
  ): Loose[] => {
    const meals = new Map(down.map((meal) => [keyOf(meal), meal]));
    for (const key of meals.keys()) if (!all.has(key)) all.set(key, fallenFruit());
    return [...all].flatMap(([key, fall]) => {
      const meal = meals.get(key);
      const loose = fall(seconds, meal, isThere);
      if (!loose && !meal) all.delete(key);
      return loose ?? [];
    });
  };
}
