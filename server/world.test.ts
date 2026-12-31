import { gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import { inWater } from '@terrain/shared/movement/in-water.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Step } from '@terrain/shared/protocol/messages.ts';
import { type Plant, plantsOf } from '@terrain/shared/world/plants.ts';
import { type Sapling, saplingsOf } from '@terrain/shared/world/saplings.ts';
import { nearestTrunk } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import map from '../shared/world/valley.json' with { type: 'json' };
import { World } from './world.ts';

// At 10 ticks a second and 2 m/s, one step is 0.2 m.
const settings = {
  ticksPerSecond: 10,
  mostTicksToCatchUp: 5,
  stepsKeptWaiting: 0,
  waitsLessAfterSeconds: 1,
  pace: { walkMetresPerSecond: 2, runMetresPerSecond: 6 },
};

const forward = (first: number, last: number): Step[] =>
  Array.from({ length: last - first + 1 }, (_, i) => ({
    number: first + i,
    x: 0,
    z: 1,
    run: false,
  }));

function joined(how = settings) {
  const world = new World(how);
  const { you } = world.join();
  const send = (steps: Step[]) => world.receive(you, { type: 'steps', steps });
  const me = () => {
    const { players, confirmed } = world.seenBy(you);
    const place = players.find((player) => player.id === you);
    return { z: place?.z ?? Number.NaN, confirmed };
  };
  const startZ = me().z;
  return { world, you, send, moved: () => me().z - startZ, confirmed: () => me().confirmed };
}

test('a step moves the player on the next tick and is confirmed', () => {
  const { world, send, moved, confirmed } = joined();
  send(forward(1, 1));
  expect(moved()).toBe(0);
  world.tick();
  expect(moved()).toBeCloseTo(0.2);
  expect(confirmed()).toBe(1);
});

test('a step sent again is not taken again', () => {
  const { world, send, moved } = joined();
  send(forward(1, 1));
  send(forward(1, 1));
  world.tick();
  send(forward(1, 1));
  world.tick();
  expect(moved()).toBeCloseTo(0.2);
});

test('a device that sends steps faster than time passes does not get further', () => {
  const { world, send, moved } = joined();
  let next = 1;
  for (let tick = 0; tick < 100; tick++) {
    send(forward(next, next + 9));
    next += 10;
    world.tick();
  }
  // 100 ticks of walking is 20 m. The catch-up allowance is worth 5 ticks, 1 m, once.
  expect(moved()).toBeGreaterThan(19.9);
  expect(moved()).toBeLessThanOrEqual(21.01);
});

test('steps held up by a short network hiccup are caught up at once', () => {
  const { world, send, moved } = joined();
  for (let tick = 0; tick < 4; tick++) world.tick();
  send(forward(1, 4));
  world.tick();
  expect(moved()).toBeCloseTo(0.8);
});

test('waiting does not save up more than the allowance', () => {
  const { world, send, moved } = joined();
  for (let tick = 0; tick < 1000; tick++) world.tick();
  send(forward(1, 50));
  world.tick();
  expect(moved()).toBeCloseTo(1);
});

test('after a long wait, a device that keeps sending all it can gets the allowance only once', () => {
  const { world, send, moved } = joined();
  for (let tick = 0; tick < 1000; tick++) world.tick();
  for (let tick = 0; tick < 10; tick++) {
    send(forward(tick * 5 + 1, tick * 5 + 5));
    world.tick();
  }
  // 5 steps at once, then 1 for each of the other 9 ticks.
  expect(moved()).toBeCloseTo(14 * 0.2);
});

test('steps beyond the allowance are given up, so an old hiccup does not delay new steps', () => {
  const { world, send, confirmed } = joined();
  for (let tick = 0; tick < 10; tick++) world.tick();
  send(forward(1, 50));
  world.tick();
  world.tick();
  expect(confirmed()).toBe(50);
});

test('players see each other move, and stop seeing one who leaves', () => {
  const { world, you, send } = joined();
  const friend = world.join().you;
  const seen = () => world.seenBy(friend).players.find((player) => player.id === you);
  const before = seen()?.z ?? Number.NaN;
  send(forward(1, 1));
  world.tick();
  expect(seen()?.z).toBeCloseTo(before + 0.2);
  world.leave(you);
  expect(seen()).toBeUndefined();
});

test('one player cannot move another', () => {
  const { world, moved } = joined();
  const other = world.join().you;
  world.receive(other, { type: 'steps', steps: forward(1, 1) });
  world.tick();
  expect(moved()).toBe(0);
});

test('a message that arrives after its player left is ignored', () => {
  const { world, you, send } = joined();
  world.leave(you);
  send(forward(1, 1));
  world.tick();
  expect(world.seenBy(world.join().you).players).toHaveLength(1);
});

test('a player who joins again stays where they are, and counts their steps from 1', () => {
  const { world, you, send, moved, confirmed } = joined();
  send(forward(1, 3));
  world.tick();
  expect(confirmed()).toBe(1);
  expect(world.joinAgain(you)).toMatchObject({ type: 'welcome', you });
  world.tick();
  expect(moved()).toBeCloseTo(0.2);
  expect(confirmed()).toBe(0);
  send(forward(1, 1));
  world.tick();
  expect(moved()).toBeCloseTo(0.4);
  expect(confirmed()).toBe(1);
});

test('joining again and again does not get a player further than time allows', () => {
  const { world, you, send, moved } = joined();
  for (let tick = 0; tick < 20; tick++) {
    for (let again = 0; again < 5; again++) {
      world.joinAgain(you);
      send(forward(1, 5));
    }
    world.tick();
  }
  // 20 ticks of walking is 4 m.
  expect(moved()).toBeLessThanOrEqual(4.001);
  expect(moved()).toBeGreaterThan(0);
});

test('each creature goes at its own pace, and at once at the new one when it joins again as another', () => {
  const { world, you, send, moved } = joined();
  const quick = { walkMetresPerSecond: 4, runMetresPerSecond: 9 };
  const start = { x: 5, z: 0, heading: 0 };
  const friend = world.join(start, quick);
  expect(friend.pace).toEqual(quick);
  send(forward(1, 1));
  world.receive(friend.you, { type: 'steps', steps: forward(1, 1) });
  world.tick();
  expect(moved()).toBeCloseTo(0.2);
  expect(world.placeOf(friend.you)?.z).toBeCloseTo(0.4);

  expect(world.joinAgain(you, quick).pace).toEqual(quick);
  send(forward(1, 1));
  world.tick();
  expect(moved()).toBeCloseTo(0.6);
});

test('a creature saved outside the valley comes back inside before anyone sees it', () => {
  const short = { ...settings, pace: { ...settings.pace, stopShortOfEdgeMetres: 8 } };
  const world = new World(short);
  const { you } = world.join({ x: 900, z: -251, heading: 1 });
  expect(world.placeOf(you)).toEqual({ x: map.half - 8, z: -(map.half - 8), heading: 1 });
});

describe('whoever joins', () => {
  const room = 0.4;
  const size = { behind: 0.2, ahead: 0.4, room };
  const pace = { ...settings.pace, roomMetres: room, turnAsideMetres: 0.5, size };
  const placeOf = (world: World, id: number) => world.placeOf(id) as Place;
  const gap = (world: World, one: number, other: number) =>
    gapBetween({ ...placeOf(world, one), ...size }, { ...placeOf(world, other), ...size });

  test('where others stand gets free ground close by, each of twelve', () => {
    const world = new World(settings);
    const all = Array.from({ length: 12 }, () => world.join(undefined, pace).you);
    expect(placeOf(world, all[0] as number)).toEqual({ x: 0, z: 0, heading: 0 });
    for (const one of all) {
      const { x, z } = placeOf(world, one);
      expect(Math.hypot(x, z)).toBeLessThan(6);
      for (const other of all) if (one < other) expect(gap(world, one, other)).toBeGreaterThan(0);
    }
  });

  test('where someone stands who looks into the valley gets the ground beside them', () => {
    const world = new World(settings);
    world.join(undefined, pace);
    const { x, z, heading } = placeOf(world, world.join(undefined, pace).you);
    expect(Math.abs(x)).toBeGreaterThan(0.8);
    expect(z).toBeCloseTo(0, 5);
    expect(heading).toBe(0);
  });

  test('comes back exactly where they were when that is free, also right beside a friend or an animal', () => {
    const animal = { x: -1.5, z: 0, heading: 0, ...size };
    const world = new World({ ...settings, bodiesAt: () => [animal] });
    world.join({ x: 1.5, z: 0, heading: 1 }, pace);
    const back = { x: 0, z: 0, heading: 2 };
    expect(placeOf(world, world.join(back, pace).you)).toEqual(back);
  });

  test('is kept out of an animal, and out of the trunks', () => {
    const tree = plantsOf(theValley(), 'tree')[3] as Plant;
    const beside = { x: tree.x + map.plants.tree.stops * tree.size + room, z: tree.z, heading: 0 };
    const animal = { ...beside, x: beside.x + 0.5, ...size };
    const world = new World({ ...settings, bodiesAt: () => [animal] });
    const { x, z, heading } = placeOf(world, world.join(beside, pace).you);
    expect(gapBetween({ x, z, heading, ...size }, animal)).toBeGreaterThan(0);
    const trunk = nearestTrunk(x, z, room);
    if (trunk) expect(Math.hypot(x - trunk.x, z - trunk.z)).toBeGreaterThan(trunk.keep - 0.001);
  });

  test('is not put in deep water, unless they were in it', () => {
    const swims = { ...pace, swimming: { metresPerSecond: 1, draughtMetres: 0.4 } };
    const isDeep = ({ x, z }: Place) => inWater({ x, z }, 0.4).deep >= 1;
    // Along the river, where dry ground and deep water are close to each other.
    let bank: Place | undefined;
    let river: Place | undefined;
    for (let x = 15; x < 60 && !river; x += 0.25) {
      const here = { x, z: 0, heading: 0 };
      if (isDeep(here)) river = { ...here, x: x + 1 };
      else bank = here;
    }
    if (!bank || !river) throw new Error('There is no river');
    const world = new World(settings);
    for (let i = 0; i < 6; i++)
      expect(isDeep(placeOf(world, world.join(bank, swims).you))).toBe(false);
    expect(placeOf(world, world.join(river, swims).you)).toEqual(river);
  });

  test('joins anyway where no ground is free', () => {
    const everywhere = { x: 0, z: 0, heading: 0, behind: 0, ahead: 0, room: 60 };
    const world = new World({ ...settings, bodiesAt: () => [everywhere] });
    expect(placeOf(world, world.join(undefined, pace).you)).toEqual({ x: 0, z: 0, heading: 0 });
  });

  test('and goes on with a wider creature is not stuck in a friend, and stays put with the same one', () => {
    const world = new World(settings);
    const you = world.join(undefined, pace).you;
    const friend = world.join({ x: 1, z: 0, heading: 0 }, pace).you;
    const [before, friends] = [placeOf(world, you), placeOf(world, friend)];
    world.joinAgain(you, pace);
    expect(placeOf(world, you)).toEqual(before);
    const wide = { behind: 0.8, ahead: 1, room: 0.9 };
    world.joinAgain(you, { ...pace, roomMetres: 0.9, size: wide });
    expect(
      gapBetween({ ...placeOf(world, you), ...wide }, { ...friends, ...size }),
    ).toBeGreaterThan(0);
    expect(placeOf(world, friend)).toEqual(friends);
  });
});

describe('tree trunks', () => {
  const tree = plantsOf(theValley(), 'tree').find(
    ({ x, z }) => Math.abs(x) < 100 && Math.abs(z) < 100,
  ) as Plant;
  const body = (roomMetres: number) => ({ ...settings.pace, roomMetres, turnAsideMetres: 0.5 });
  const fromTrunk = (world: World, id: number) => {
    const { x, z } = world.placeOf(id) as Place;
    return Math.hypot(x - tree.x, z - tree.z) - map.plants.tree.stops * tree.size;
  };

  test('stop a player who walks into one, whatever the device says', () => {
    const world = new World(settings);
    const { you } = world.join({ x: tree.x, z: tree.z - 3, heading: 0 }, body(0.4));
    for (let number = 1; number <= 30; number++) {
      world.receive(you, { type: 'steps', steps: forward(number, number) });
      world.tick();
      expect(fromTrunk(world, you)).toBeGreaterThan(0.399);
    }
  });

  test('are not stood in by a player who comes back', () => {
    const world = new World(settings);
    const { you } = world.join({ x: tree.x, z: tree.z, heading: 0 }, body(0.4));
    expect(fromTrunk(world, you)).toBeGreaterThan(0.399);
  });

  test('let out a creature that was made wider beside one', () => {
    const world = new World(settings);
    const stops = map.plants.tree.stops * tree.size;
    const { you } = world.join({ x: tree.x + stops + 0.3, z: tree.z, heading: 0 }, body(0.25));
    world.joinAgain(you, body(1));
    expect(fromTrunk(world, you)).toBeGreaterThan(0.999);
  });
});

describe('saplings', () => {
  const sapling = saplingsOf(theValley()).find(
    ({ x, z }) => Math.abs(x) < 100 && Math.abs(z) < 100,
  ) as Sapling;
  const body = (roomMetres: number) => ({ ...settings.pace, roomMetres, turnAsideMetres: 0.5 });
  const fromStem = ({ x, z }: Place) => Math.hypot(x - sapling.x, z - sapling.z) - sapling.radius;
  const start = { x: sapling.x, z: sapling.z - 2, heading: 0 };

  test('stop a player who walks into one, whatever the device says', () => {
    const world = new World(settings);
    const { you } = world.join(start, body(0.4));
    for (let number = 1; number <= 30; number++) {
      world.receive(you, { type: 'steps', steps: forward(number, number) });
      world.tick();
      expect(fromStem(world.placeOf(you) as Place)).toBeGreaterThan(0.399);
    }
  });

  test('are not stood in by a creature that wakes up inside one', () => {
    const world = new World(settings);
    const { you } = world.join({ x: sapling.x, z: sapling.z, heading: 0 }, body(0.4));
    expect(fromStem(world.placeOf(you) as Place)).toBeGreaterThan(0.399);
  });
});

describe('when steps may wait for the next ticks', () => {
  const waiting = () => joined({ ...settings, stepsKeptWaiting: 2 });

  test('a player whose steps arrive two at a time moves one step in every tick', () => {
    const { world, send, moved } = waiting();
    const places: number[] = [];
    for (let tick = 0; tick < 10; tick++) {
      if (tick % 2 === 0) send(forward(tick + 1, tick + 2));
      world.tick();
      places.push(moved());
    }
    places.forEach((place, tick) => {
      expect(place).toBeCloseTo(0.2 * (tick + 1));
    });
  });

  test('no more of them wait than may, however many arrive at once', () => {
    const { world, send, confirmed } = waiting();
    for (let tick = 0; tick < 5; tick++) world.tick();
    send(forward(1, 5));
    world.tick();
    expect(confirmed()).toBe(3);
  });

  test('a player who stops still takes all the steps that were asked for', () => {
    const { world, send, moved } = waiting();
    for (let tick = 0; tick < 5; tick++) world.tick();
    send(forward(1, 5));
    for (let tick = 0; tick < 3; tick++) world.tick();
    expect(moved()).toBeCloseTo(1);
  });

  describe('after one hiccup in an even run', () => {
    // What the player's own device and a friend's are told in every tick.
    const { world, you, send, confirmed } = waiting();
    const { you: friend } = world.join();
    const seenBy = (id: number) =>
      world.seenBy(id).players.find((player) => player.id === you)?.z ?? 0;
    const ticks: { asked: number; confirmed: number; own: number; friend: number }[] = [];
    let [asked, late] = [0, 0];
    for (let tick = 1; tick <= 60; tick++) {
      late++;
      if (tick < 10 || tick > 12) {
        send(forward(asked + 1, asked + late));
        asked += late;
        late = 0;
      }
      world.tick();
      ticks.push({ asked, confirmed: confirmed(), own: seenBy(you), friend: seenBy(friend) });
    }
    const caughtUp = ticks.slice(13);

    test('steps wait at first, and after some even seconds no more', () => {
      expect(caughtUp[0]?.confirmed).toBe((caughtUp[0]?.asked ?? 0) - 2);
      const last = ticks.at(-1);
      expect(last?.confirmed).toBe(last?.asked);
      expect(last?.friend).toBeCloseTo(0.2 * (last?.asked ?? 0));
    });

    test('friends see no jump while the wait gets shorter', () => {
      const moves = caughtUp.slice(1).map(({ friend }, i) => friend - (caughtUp[i]?.friend ?? 0));
      // A tenth faster is too little to see.
      expect(Math.max(...moves)).toBeLessThan(0.2 * 1.11);
      expect(Math.min(...moves)).toBeGreaterThan(0.2 * 0.99);
    });

    test('the player is always told exactly where the last confirmed step led', () => {
      for (const { own, confirmed: steps } of ticks) expect(own).toBeCloseTo(0.2 * steps);
    });

    // Whether the player stops by letting go, or pushes on into the edge of the valley.
    test.each([
      { how: 'stops', edge: false },
      { how: 'comes to the edge of the valley', edge: true },
    ])('a friend sees a player who $how stand still at once', ({ edge }) => {
      const world = new World({ ...settings, stepsKeptWaiting: 2 });
      const start = edge ? { x: map.half - 1.7, z: map.half - 1.7, heading: 0 } : undefined;
      const { you } = world.join(start);
      const { you: friend } = world.join();
      const seen = () => {
        const place = world.seenBy(friend).players.find((player) => player.id === you);
        return { x: place?.x ?? Number.NaN, z: place?.z ?? Number.NaN };
      };
      const slant = (number: number) => ({ number, x: Math.SQRT1_2, z: Math.SQRT1_2, run: false });
      for (let tick = 0; tick < 3; tick++) world.tick();
      // Two steps too many at once, and then evenly until the server has just taken one of them extra.
      world.receive(you, { type: 'steps', steps: [1, 2, 3].map(slant) });
      world.tick();
      let number = 3;
      const behind = () => Math.hypot(...offset());
      const offset = (): [number, number] => {
        const real = world.placeOf(you) ?? { x: Number.NaN, z: Number.NaN };
        return [real.x - seen().x, real.z - seen().z];
      };
      while (behind() < 0.1) {
        expect(number).toBeLessThan(30);
        world.receive(you, { type: 'steps', steps: [slant(++number)] });
        world.tick();
      }
      const places = [seen()];
      for (let tick = 0; tick < 8; tick++) {
        if (edge) world.receive(you, { type: 'steps', steps: [slant(++number)] });
        world.tick();
        places.push(seen());
      }
      const moves = places
        .slice(1)
        .map(({ x, z }, i) => Math.hypot(x - (places[i]?.x ?? 0), z - (places[i]?.z ?? 0)));
      // Never faster than a walk, and then not at all.
      expect(Math.max(...moves)).toBeLessThan(0.2 * 1.11);
      expect(Math.max(...moves.slice(4))).toBeLessThan(1e-9);
      expect(behind()).toBeLessThan(1e-9);
    });
  });
});

test('says how much ground each player takes up where they are, for those who go round them', () => {
  const world = new World(settings);
  const size = { behind: 0.2, ahead: 0.9, room: 0.4 };
  const long = world.join({ x: 5, z: 6, heading: 1 }, { ...settings.pace, size });
  const changed = { ...size, ahead: 0.1 };
  expect(world.bodies()).toEqual([{ x: 5, z: 6, heading: 1, ...size }]);
  world.joinAgain(long.you, { ...settings.pace, size: changed });
  expect(world.bodies()).toEqual([{ x: 5, z: 6, heading: 1, ...changed }]);
  world.leave(long.you);
  expect(world.bodies()).toEqual([]);
});

describe('a step that leads nowhere', () => {
  const lost: unknown[] = [];
  const world = new World({ ...settings, onLost: () => lost.push('one') });
  const nowhere = { ...settings.pace, walkMetresPerSecond: Number.NaN };
  const from = { x: 3, z: 4, heading: 1 };

  test('leaves the player at their last good place, and is told and dealt with', () => {
    const { you } = world.join(from, nowhere);
    world.receive(you, { type: 'steps', steps: forward(1, 1) });
    world.tick();
    expect(world.placeOf(you)).toEqual(from);
    expect(world.seenBy(you).confirmed).toBe(1);
    expect(lost).toHaveLength(1);
    // They can go on as soon as steps lead somewhere again.
    world.joinAgain(you, settings.pace);
    world.receive(you, { type: 'steps', steps: forward(1, 1) });
    world.tick();
    expect(world.placeOf(you)?.z).toBeCloseTo(4.2);
    expect(lost).toHaveLength(1);
  });

  test('someone who was nowhere last time starts where new players do', () => {
    const { you } = world.join({ ...from, x: Number.NaN }, settings.pace);
    expect(world.placeOf(you)).toEqual({ x: 0, z: 0, heading: 0 });
  });
});

test('a slowed creature is still slow when it comes back on a new connection, from its first step', () => {
  const { world, you, send, moved } = joined();
  world.slow(you, 0.5);
  world.joinAgain(you);
  send(forward(1, 1));
  world.tick();
  expect(moved()).toBeCloseTo(0.1);
});
