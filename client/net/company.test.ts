import { browseSpot } from '@terrain/shared/world/browse.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type {
  Doing,
  Friend,
  ServerMessage,
  StepsMessage,
} from '@terrain/shared/protocol/messages.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import { World } from '../../server/world.ts';
import { fruitPlace } from '../world/food/fruit-place.ts';
import { Company } from './company.ts';

const settings = {
  ticksPerSecond: 30,
  mostTicksToCatchUp: 15,
  stepsKeptWaiting: 4,
  waitsLessAfterSeconds: 2,
  pace: { walkMetresPerSecond: 2, runMetresPerSecond: 6 },
};
const sky = { dayLightSeconds: 100, nightSeconds: 50 };
const opened = { turn: 1, friendsBehindSeconds: 0.1, sky, creature: starter };
const FRAME = 1 / 60;
const forward = { x: 0, z: 1, run: false };
const still = { x: 0, z: 0, run: false };

/** Several real devices on one real server world, with a tenth of a second between them each way. */
function together() {
  const world = new World(settings);
  const devices: { you: number; company: Company; push: typeof forward }[] = [];
  const underWay: { due: number; arrive: () => void }[] = [];
  let now = 100;
  let frames = 0;
  const post = (arrive: () => void) => underWay.push({ due: now + 0.1, arrive });
  const join = () => {
    const company = new Company();
    const welcome = { ...world.join(), ...opened };
    const device = { you: welcome.you, company, push: still };
    devices.push(device);
    post(() => company.hear(welcome, now));
    return device;
  };
  const play = (seconds: number, eachFrame = () => {}) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i++) {
      now += FRAME;
      while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
      for (const { you, company, push } of devices) {
        const steps: StepsMessage | undefined = company.pass(FRAME, push);
        if (steps) post(() => world.receive(you, steps));
      }
      if (++frames % 2 === 0) {
        world.tick();
        for (const { you, company } of devices) {
          const seen: ServerMessage = world.seenBy(you);
          post(() => company.hear(seen, now));
        }
      }
      eachFrame();
    }
  };
  return { world, join, play, now: () => now, devices };
}

test('friends see each other walk smoothly, and end up where the server says', () => {
  const { join, play, now } = together();
  const [fern, moss] = [join(), join()];
  play(1);
  fern.push = forward;
  const seen = () => moss.company.others(now()).get(fern.you)?.z ?? Number.NaN;
  let last = seen();
  let biggestStep = 0;
  play(2, () => {
    const next = seen();
    expect(next).toBeGreaterThanOrEqual(last);
    biggestStep = Math.max(biggestStep, next - last);
    last = next;
  });
  // Walking is 33 mm in a frame.
  expect(biggestStep).toBeLessThan(0.045);
  fern.push = still;
  play(1);
  expect(seen()).toBeCloseTo(4, 1);
  expect(fern.company.you()?.z).toBeCloseTo(seen(), 2);
});

test('you are not one of the others', () => {
  const { join, play, now } = together();
  const [fern, moss] = [join(), join()];
  play(1);
  expect([...fern.company.others(now()).keys()]).toEqual([moss.you]);
});

test('a friend who leaves is no longer there', () => {
  const { join, play, now, world, devices } = together();
  const [fern, moss] = [join(), join()];
  play(1);
  world.leave(moss.you);
  devices.pop();
  play(0.5);
  expect(fern.company.others(now()).size).toBe(0);
});

test('nobody is anywhere before the server has said so', () => {
  const company = new Company();
  company.hear({ type: 'welcome', you: 1, tickSeconds: 1 / 30, pace: settings.pace, ...opened }, 1);
  expect(company.pass(0.1, forward)).toBeUndefined();
  expect(company.you()).toBeUndefined();
  expect(company.others(1).size).toBe(0);
});

test('after joining again, on a server that started anew, everything goes on from its word', () => {
  const company = new Company();
  let started = 50;
  const hear = (tick: number, you: number, z: number) => {
    const players = [
      { id: you, x: 0, z, heading: 0 },
      { id: 9, x: tick, z: 0, heading: 0 },
    ];
    company.hear({ type: 'world', tick, confirmed: 0, players }, started + tick / 30);
  };
  const welcome = { type: 'welcome', tickSeconds: 1 / 30, pace: settings.pace, ...opened } as const;
  company.hear({ ...welcome, you: 7 }, 0);
  for (let tick = 5000; tick < 5010; tick++) hear(tick, 7, 3);
  company.pass(0.5, forward);
  started = 300;
  company.hear({ ...welcome, you: 1 }, started);
  for (let tick = 1; tick < 30; tick++) hear(tick, 1, 40);
  expect(company.you()?.z).toBe(40);
  expect(company.serverSeconds(started + 29 / 30)).toBeCloseTo(29 / 30);
  // A server that starts anew counts steps from the beginning.
  const newcomer = new Company();
  newcomer.hear({ ...welcome, you: 1 }, 1);
  newcomer.hear(
    { type: 'world', tick: 1, confirmed: 0, players: [{ id: 1, x: 0, z: 40, heading: 0 }] },
    1,
  );
  expect(company.pass(0.1, forward)).toEqual(newcomer.pass(0.1, forward));
  // Another player's place from before the restart must not be mixed in.
  const x = company.others(started + 29 / 30).get(9)?.x ?? Number.NaN;
  expect(x).toBeGreaterThan(20);
  expect(x).toBeLessThan(30);
});

test('while joining again, everyone stays in the picture, and nothing is sent that the server would mistake', () => {
  const company = new Company();
  const welcome = { type: 'welcome', tickSeconds: 1 / 30, pace: settings.pace, ...opened } as const;
  const players = [
    { id: 7, x: 0, z: 3, heading: 0 },
    { id: 9, x: 5, z: 0, heading: 0 },
  ];
  company.hear({ ...welcome, you: 7 }, 0);
  company.hear({ type: 'world', tick: 1, confirmed: 0, players }, 0);
  company.hear({ ...welcome, you: 1 }, 1);
  expect(company.you()?.z).toBe(3);
  expect(company.others(1).get(9)?.x).toBe(5);
  expect(company.pass(0.1, forward)).toBeUndefined();
});

test("says how long the server's days are only once it knows the server's time", () => {
  const company = new Company();
  expect(company.sky()).toBeUndefined();
  const welcome = { ...new World(settings).join(), ...opened };
  company.hear(welcome, 100);
  // The time is in the word about the world that follows.
  expect(company.sky()).toBeUndefined();
  company.hear({ type: 'world', tick: 9, confirmed: 0, players: [] }, 100.1);
  expect(company.sky()).toEqual(sky);
});

describe('animals', () => {
  const company = new Company();
  const looks = [{ ids: [-1, -2], creature: strider }];
  const welcome = { ...new World(settings).join(), ...opened, animals: looks };
  company.hear(welcome, 100);
  for (let tick = 1; tick <= 30; tick++) {
    const animals = [
      { id: -1, x: tick, z: 0, heading: 0 },
      { id: -2, x: 0, z: 5, heading: 1 },
    ];
    company.hear({ type: 'world', tick, confirmed: 0, players: [], animals }, 100 + tick / 30);
  }

  test('are seen as the bodies they have, moving evenly between the places the server says', () => {
    // A tenth of a second ago, which is 3 ticks, and half a tick more.
    const seen = company.animals(101 - 0.5 / 30);
    expect(seen.get(-1)?.place.x).toBeCloseTo(26.5);
    expect(seen.get(-2)).toEqual({ place: { x: 0, z: 5, heading: 1 }, creature: strider });
  });

  test('are never taken for other players', () => {
    expect(company.others(101).size).toBe(0);
  });
});

test('someone who is told to be nowhere is left out until there is word of where they are', () => {
  const company = new Company();
  const at = (x: number | null) =>
    ({ x, z: 1, heading: 0 }) as { x: number; z: number; heading: number };
  const world = (tick: number, x: number | null): ServerMessage => ({
    ...{ type: 'world', tick, confirmed: 0 },
    players: [
      { id: 1, ...at(x) },
      { id: 2, ...at(x) },
    ],
    animals: [{ id: -1, ...at(x) }],
  });
  company.hear(
    {
      ...{ type: 'welcome', you: 1, tickSeconds: 1 / 30, pace: settings.pace, ...opened },
      animals: [{ ids: [-1], creature: starter }],
    },
    100,
  );
  company.hear(world(1, null), 100);
  expect(company.you()).toBeUndefined();
  expect(company.others(100.2).size + company.animals(100.2).size).toBe(0);
  company.hear(world(2, 9), 100.1);
  company.hear(world(3, null), 100.2);
  expect(company.you()?.x).toBe(9);
  company.hear(world(4, 9), 100.3);
  for (const seen of [company.others(101).get(2), company.animals(101).get(-1)?.place])
    expect(seen?.x).toBe(9);
});

describe('friends', () => {
  const heading = 0;
  const start = { type: 'welcome', you: 1, tickSeconds: 1 / 30, pace: settings.pace } as const;
  const world = (tick: number, ...others: ({ id: number } & Doing)[]): ServerMessage => ({
    ...{ type: 'world', tick, confirmed: 0 },
    players: [{ id: 1 }, ...others].map((one) => ({ x: 5, z: 1, heading, ...one })),
  });
  const joined = (...friends: Friend[]) => {
    const company = new Company();
    company.hear({ ...start, ...opened, friends }, 100);
    return company;
  };
  const seen = (company: Company, now = 101) =>
    [...company.friends(now)].map(([id, { creature }]) => [id, creature]);

  test('are seen as what they made, whether they were there first, came later, or changed', () => {
    const company = joined({ id: 2, creature: strider });
    // The server may say this before its first word about the world.
    company.hear({ type: 'friend', id: 3, creature: strider }, 100);
    company.hear(world(1, { id: 2 }, { id: 3 }), 100);
    expect(seen(company)).toEqual([
      [2, strider],
      [3, strider],
    ]);
    company.hear({ type: 'friend', id: 2, creature: ribbon }, 100.1);
    company.hear(world(2, { id: 2 }, { id: 3 }), 100.1);
    expect(seen(company)).toEqual([
      [2, ribbon],
      [3, strider],
    ]);
  });

  test('who leave and come back under a new number are there once', () => {
    const company = joined({ id: 2, creature: strider });
    company.hear(world(1, { id: 2 }), 100);
    company.hear(world(2), 100.1);
    expect(seen(company)).toEqual([]);
    company.hear({ type: 'friend', id: 3, creature: strider }, 100.2);
    company.hear(world(3, { id: 3 }), 100.2);
    expect(seen(company)).toEqual([[3, strider]]);
  });

  test('whose creature nobody has told of are left out, and everything else goes on', () => {
    const company = joined({ id: 2, creature: strider });
    company.hear(world(1, { id: 9 }, { id: 2 }), 100);
    expect(seen(company)).toEqual([[2, strider]]);
    expect(company.you()).toBeDefined();
  });

  test('eat with their head at the fruit, drink at the ground, and droop when worn out', () => {
    const creature = strider;
    const company = joined({ id: 2, creature }, { id: 3, creature }, { id: 4, creature });
    const fruit = { plant: 0, fruit: 1 };
    company.hear(
      world(1, { id: 2, eats: true, fruit }, { id: 3, eats: true }, { id: 4, droops: true }),
      100,
    );
    const friends = company.friends(101);
    expect(friends.get(2)?.mind).toMatchObject({ eats: true, food: fruitPlace(0, 1) });
    expect(friends.get(2)?.fruit).toEqual(fruit);
    expect(friends.get(3)?.mind).toMatchObject({ eats: true });
    expect(friends.get(3)?.mind?.food).toBeUndefined();
    expect(friends.get(4)?.mind).toMatchObject({ droops: true });
    company.hear(world(2, { id: 2 }), 100.1);
    expect(company.friends(101).get(2)?.mind?.eats).toBeFalsy();
  });

  test('eat leaves with their mouth at them, where the friend is drawn, and grass at the ground', () => {
    const creature = strider;
    const company = joined({ id: 2, creature }, { id: 3, creature });
    const browsing = { of: 'shrub', at: 0 } as const;
    const grazing = { of: 'grass', at: 0 } as const;
    const shrub = browseSpot('shrub', 0) as { x: number; z: number };
    // It stands just before the shrub and looks along +z, into it.
    const there = { x: shrub.x, z: shrub.z - 1 };
    company.hear(
      world(1, { id: 2, eats: true, browsing, ...there }, { id: 3, eats: true, browsing: grazing }),
      100,
    );
    const friends = company.friends(101);
    const food = friends.get(2)?.mind?.food;
    expect(food).toMatchObject({ stays: true });
    expect(Math.hypot((food?.x ?? 0) - shrub.x, (food?.z ?? 0) - shrub.z)).toBeLessThan(2.5);
    expect(food?.up).toBeGreaterThan(0);
    expect(friends.get(3)?.mind).toMatchObject({ eats: true });
    expect(friends.get(3)?.mind?.food).toBeUndefined();
  });
});

test('an animal eats or watches someone, who is where this device draws them', () => {
  const company = new Company();
  const heading = 0;
  const world = (tick: number, minds: object[]): ServerMessage => ({
    ...{ type: 'world', tick, confirmed: 0 },
    players: [
      { id: 1, x: 5, z: 1, heading },
      { id: 2, x: 9, z: 2, heading },
    ],
    animals: minds.map((mind, i) => ({ id: -1 - i, x: 1, z: 1, heading, ...mind })),
  });
  company.hear(
    {
      ...{ type: 'welcome', you: 1, tickSeconds: 1 / 30, pace: settings.pace, ...opened },
      animals: [{ ids: [-1, -2, -3], creature: starter }],
    },
    100,
  );
  company.hear(world(1, [{ eats: true }, { watches: 1 }, { watches: 2 }]), 100);
  const minds = () => [-1, -2, -3].map((id) => company.animals(100.2).get(id)?.mind);
  const [first, second, third] = minds();
  expect(first).toMatchObject({ eats: true });
  expect(second?.watches).toMatchObject({ x: 5, z: 1 });
  expect(third?.watches).toMatchObject({ x: 9, z: 2 });
  // Someone who has left is not looked at any more.
  company.hear(world(2, [{}, {}, { watches: 7 }]), 100.1);
  expect(minds().map((mind) => [mind?.eats, mind?.watches])).toEqual(
    Array(3).fill([undefined, undefined]),
  );
});
