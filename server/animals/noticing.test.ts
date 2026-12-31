import { starter } from '@terrain/shared/design/starter.ts';
import { walk } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { nearestTrunk } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { gettingAbout } from '../getting-about.ts';
import { Animals } from './animals.ts';
import { type Kind, kinds } from './kinds.ts';

/*
 * What players do in the valley, with all the animals that live there: walk up to them, stand still among them, run at
 * them, and corner them.
 */

const TICK = 1 / 30;
const SECOND = 30;
const valley = theValley();
const paceOf = gettingAbout(tuning);
const pace = paceOf(starter);
const SEEDS = [1, 2, 3, 4];

/** The same uneven numbers from 0 to 1 every time. */
function chances(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

interface Spot {
  x: number;
  z: number;
}
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const kind = (temper: Kind['temper']) => {
  const at = kinds.findIndex((one) => one.temper === temper);
  return { ...(kinds[at] as Kind), at, numbers: tuning[temper] };
};
const [grazers, plodders, peepers] = [kind('grazers'), kind('plodders'), kind('peepers')];

/** The whole valley, after its animals have lived there for a while. */
function valleyFor(seed: number) {
  const animals = new Animals(kinds, { tuning, paceOf, chance: chances(seed) });
  const of = ({ at }: { at: number }) => {
    const ids = animals.looks[at]?.ids ?? [];
    return animals.seen().filter(({ id }) => ids.includes(id));
  };
  const pass = (seconds: number, players: Player[] = [], each = () => {}) => {
    for (let i = 0; i < seconds * SECOND; i++) {
      animals.remember(i);
      for (const player of players) player.go(animals);
      animals.tick(
        TICK,
        players.map(({ id, place }) => ({ id, ...place, ...pace.size })),
      );
      each();
    }
  };
  pass(20);
  return { of, pass };
}

/** Someone who walks, runs or stands, as a player's device would. */
class Player {
  place;
  readonly id: number;
  #to: (() => Spot) | undefined;
  #run = false;
  constructor(at: Spot, id = 1) {
    this.id = id;
    this.place = { x: at.x, z: at.z, heading: 0 };
  }
  head(to: () => Spot, { run = false } = {}) {
    this.#to = to;
    this.#run = run;
  }
  stand() {
    this.#to = undefined;
  }
  go(animals: Animals) {
    if (!this.#to) return;
    const to = this.#to();
    const far = apart(to, this.place);
    if (far < 0.1) return;
    const push = {
      x: (to.x - this.place.x) / far,
      z: (to.z - this.place.z) / far,
      run: this.#run,
    };
    this.place = walk(this.place, push, pace, TICK, animals.bodiesAt(undefined));
  }
}

const middleOf = (spots: Spot[]) => ({
  x: spots.reduce((sum, { x }) => sum + x, 0) / spots.length,
  z: spots.reduce((sum, { z }) => sum + z, 0) / spots.length,
});
/** Whether no trunk is in the way here. */
const isClear = (at: Spot) => {
  const trunk = nearestTrunk(at.x, at.z, 0.5);
  return !trunk || apart(trunk, at) > trunk.keep;
};
/** A dry place this far from them, on the side that has one. */
function beside(spots: Spot[], metres: number, from = 0): Spot {
  const { x, z } = middleOf(spots);
  for (let way = from; way < from + 2 * Math.PI; way += 0.3) {
    const at = { x: x + metres * Math.sin(way), z: z + metres * Math.cos(way) };
    const line = Array.from({ length: 20 }, (_, i) => i / 20);
    if (
      line.every(
        (share) => !valley.waterAt(at.x + (x - at.x) * share, at.z + (z - at.z) * share),
      ) &&
      isClear(at)
    )
      return at;
  }
  throw new Error('There is water all round them');
}
/** How far the fastest of them goes in this time, as metres a second. */
function fastest(world: ReturnType<typeof valleyFor>, herd: { at: number }) {
  let before = world.of(herd);
  let most = 0;
  return {
    look() {
      const now = world.of(herd);
      now.forEach((one, i) => {
        most = Math.max(most, apart(one, before[i] as Spot) / TICK);
      });
      before = now;
    },
    get most() {
      return most;
    },
  };
}

describe('with nobody near', () => {
  test('all three kinds eat with their heads down, and look at nobody', () => {
    const { of, pass } = valleyFor(1);
    for (const one of [grazers, plodders, peepers]) {
      let [eats, looks, all] = [0, 0, 0];
      pass(60, [new Player({ x: 100, z: 100 })], () => {
        for (const { eats: isEating, watches } of of(one)) {
          all++;
          if (isEating) eats++;
          if (watches !== undefined) looks++;
        }
      });
      expect(eats / all).toBeGreaterThan(0.2);
      expect(eats / all).toBeLessThan(0.95);
      expect(looks).toBe(0);
    }
  });
});

describe('a player who walks up to the grazers', () => {
  test.each(SEEDS)('is looked at, and gets near without scaring them (day %i)', (seed) => {
    const world = valleyFor(seed);
    const herd = () => world.of(grazers);
    const player = new Player(beside(herd(), 18), 7);
    const looked = new Set<number>();
    const pace = fastest(world, grazers);
    let nearest = Number.POSITIVE_INFINITY;
    player.head(() => middleOf(herd()));
    world.pass(12, [player], () => {
      pace.look();
      for (const one of herd()) {
        nearest = Math.min(nearest, apart(one, player.place));
        if (one.watches === undefined) continue;
        expect(one.watches).toBe(7);
        // Nobody eats and looks up at the same time.
        expect(one.eats).toBeFalsy();
        looked.add(one.id);
      }
    });
    expect(looked.size).toBeGreaterThanOrEqual(3);
    expect(nearest).toBeLessThan(4);
    expect(pace.most).toBeLessThan(paceOf(grazers.design).walkMetresPerSecond * 1.1);
  });

  test('and then stays there sees them go on eating, and look up again now and then', () => {
    const world = valleyFor(2);
    const player = new Player(beside(world.of(grazers), 5));
    world.pass(15, [player]);
    let [eats, looks, all] = [0, 0, 0];
    world.pass(60, [player], () => {
      for (const one of world.of(grazers)) {
        all++;
        if (one.eats) eats++;
        if (one.watches !== undefined) looks++;
      }
    });
    expect(eats / all).toBeGreaterThan(0.2);
    expect(looks / all).toBeGreaterThan(0.03);
    expect(looks / all).toBeLessThan(0.5);
  });
});

describe('a player who runs at the grazers', () => {
  test.each(SEEDS)('sets off all of them, and they come back when it is quiet (day %i)', (seed) => {
    const world = valleyFor(seed);
    const herd = () => world.of(grazers);
    const walks = paceOf(grazers.design).walkMetresPerSecond;
    const player = new Player(beside(herd(), 20));
    const ran = new Set<number>();
    let before = herd();
    player.head(() => middleOf(herd()), { run: true });
    world.pass(6, [player], () => {
      const now = herd();
      now.forEach((one, i) => {
        if (apart(one, before[i] as Spot) / TICK > walks * 1.3) ran.add(one.id);
        expect(valley.waterAt(one.x, one.z)).toBeUndefined();
      });
      before = now;
    });
    expect(ran.size).toBe(grazers.numbers.groupSize);

    // The player goes home. Soon the animals are calm, and in the end back where they live.
    player.head(() => ({ x: 0, z: 0 }));
    world.pass(20, [player]);
    const pace = fastest(world, grazers);
    let eats = 0;
    world.pass(100, [player], () => {
      pace.look();
      eats += herd().filter((one) => one.eats).length;
    });
    expect(pace.most).toBeLessThan(walks * 1.1);
    expect(eats).toBeGreaterThan(0);
    for (const one of herd())
      expect(apart(one, grazers.home)).toBeLessThan(grazers.numbers.homeMetres + 1);
  });

  test.each([1, 2])(
    'and never stops is not run from for ever, so that nobody is worn out (day %i)',
    (seed) => {
      const world = valleyFor(seed);
      const walks = paceOf(grazers.design).walkMetresPerSecond;
      const first = () => world.of(grazers)[0] as Spot;
      // Beside the one it runs at, and not the middle of the group, from which that one may be much nearer.
      const player = new Player(beside([first()], 15));
      player.head(first, { run: true });
      let before = first();
      let running = 0;
      world.pass(60, [player], () => {
        const now = first();
        if (apart(now, before) / TICK > walks * 1.15) running++;
        before = now;
      });
      expect(running / SECOND).toBeGreaterThan(2);
      expect(running / SECOND).toBeLessThan(30);
      // However far that was, it finds its way home.
      player.stand();
      world.pass(150, [player]);
      expect(apart(first(), grazers.home)).toBeLessThan(grazers.numbers.homeMetres + 1);
    },
  );

  test('from two sides with a friend drives none of them into water or a trunk', () => {
    for (const seed of SEEDS) {
      const world = valleyFor(seed);
      const herd = () => world.of(grazers);
      const players = [
        new Player(beside(herd(), 14, 0), 1),
        new Player(beside(herd(), 14, Math.PI), 2),
      ];
      for (const player of players) player.head(() => middleOf(herd()), { run: true });
      world.pass(15, players, () => {
        for (const { x, z } of herd()) {
          expect(valley.waterAt(x, z)).toBeUndefined();
          const trunk = nearestTrunk(x, z, pace.roomMetres ?? 0);
          if (trunk) expect(apart(trunk, { x, z })).toBeGreaterThan(trunk.keep - 0.1);
        }
      });
    }
  });
});

describe('a grazer that is cornered', () => {
  test('between the river and someone who runs at it gets past them', () => {
    for (const seed of SEEDS) {
      const world = valleyFor(seed);
      const one = () => world.of(grazers)[0] as Spot;
      // The river is to the east, and the player comes from the west.
      const player = new Player({ x: one().x - 5, z: one().z });
      player.head(() => ({ x: one().x - 1, z: one().z }), { run: true });
      world.pass(8, [player], () => expect(valley.waterAt(one().x, one().z)).toBeUndefined());
      player.stand();
      world.pass(15, [player]);
      expect(apart(one(), player.place)).toBeGreaterThan(tuning.animals.asideMetres);
    }
  });

  test('between a tree and a player who stays there finds its way out', () => {
    let cornered = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const world = valleyFor(seed);
      const herd = world.of(grazers);
      const at = herd.findIndex(({ x, z }) => nearestTrunk(x, z, 1.6));
      if (at < 0) continue;
      const one = () => world.of(grazers)[at] as Spot;
      const player = new Player(beside([one()], 4));
      // They push it right up against the trunk, and then stay where they are.
      player.head(() => {
        const trunk = nearestTrunk(one().x, one().z, 3) ?? one();
        const far = apart(trunk, one()) || 1;
        return {
          x: one().x + (0.8 * (one().x - trunk.x)) / far,
          z: one().z + (0.8 * (one().z - trunk.z)) / far,
        };
      });
      world.pass(6, [player]);
      player.stand();
      world.pass(10, [player]);
      cornered++;
      expect(apart(one(), player.place)).toBeGreaterThan(tuning.animals.asideMetres * 0.9);
    }
    expect(cornered).toBeGreaterThan(2);
  });
});

test('the big plodders hardly care: they keep to their walk when someone runs up to them', () => {
  const world = valleyFor(1);
  const player = new Player(beside(world.of(plodders), 15));
  const pace = fastest(world, plodders);
  player.head(() => middleOf(world.of(plodders)), { run: true });
  let looks = 0;
  world.pass(10, [player], () => {
    pace.look();
    looks += world.of(plodders).filter((one) => one.watches !== undefined).length;
  });
  expect(looks).toBeGreaterThan(0);
  expect(pace.most).toBeLessThan(paceOf(plodders.design).walkMetresPerSecond * 1.2);
});

describe('the little peepers', () => {
  const nearestOf = (herd: Spot[], player: Player) =>
    Math.min(...herd.map((one) => apart(one, player.place)));

  test.each(SEEDS)('come a little closer to someone who stands still (day %i)', (seed) => {
    const world = valleyFor(seed);
    const player = new Player(beside(world.of(peepers), 8));
    let nearest = Number.POSITIVE_INFINITY;
    world.pass(25, [player], () => {
      nearest = Math.min(nearest, nearestOf(world.of(peepers), player));
    });
    expect(nearest).toBeLessThan(peepers.numbers.curiousMetres + 0.7);
    // Near, and not in the way.
    expect(nearest).toBeGreaterThan(1);
  });

  test('do not follow someone who walks away', () => {
    for (const seed of SEEDS) {
      const world = valleyFor(seed);
      const start = beside(world.of(peepers), 7);
      const player = new Player(start);
      world.pass(12, [player]);
      const { x, z } = peepers.home;
      const far = apart(start, peepers.home) || 1;
      player.head(() => ({
        x: x + ((start.x - x) / far) * 45,
        z: z + ((start.z - z) / far) * 45,
      }));
      world.pass(25, [player]);
      expect(nearestOf(world.of(peepers), player)).toBeGreaterThan(12);
      for (const one of world.of(peepers))
        expect(apart(one, peepers.home)).toBeLessThan(peepers.numbers.homeMetres + 1);
    }
  });
});

test('about 12 animals live in the valley: big ones in the open, and the little ones by the forest', () => {
  const world = valleyFor(1);
  const all = kinds.map((_, at) => world.of({ at }));
  expect(all.flat()).toHaveLength(12);
  const zones = kinds.map(({ home }) => valley.zoneAt(home.x, home.z));
  expect(zones).toEqual(['riverbank', 'riverbank', 'forest floor']);
});
