import { describe, expect, test } from 'vitest';
import { trunksNear } from '../world/trunks.ts';
import map from '../world/valley.json' with { type: 'json' };
import { AT_REST, isClearOf, type Passing, stepAmong, wayOutOf } from './among-players.ts';
import type { Body } from './bodies-apart.ts';
import type { Pace, Place, Push } from './walk.ts';

const TICK = 1 / 30;
const passing = {
  pushSeconds: 1.5,
  pauseSeconds: 0.4,
  forgetSeconds: 2,
  patienceSeconds: 3.5,
  awayMetres: 2,
  slowShare: 0.5,
  fullPaceSeconds: 2,
  clearSeconds: 0.5,
};
const pace: Pace = {
  walkMetresPerSecond: 3,
  runMetresPerSecond: 8,
  turnAsideMetres: 0.5,
  roomMetres: 0.4,
  passing,
};
const north: Push = { x: 0, z: 1, run: false };
const STILL: Push = { x: 0, z: 0, run: false };
const start: Place = { x: 0, z: 0, heading: 0 };

const round = (x: number, z: number): Body => ({
  x,
  z,
  heading: 0,
  behind: 0,
  ahead: 0,
  room: 0.4,
});
/** So many bodies shoulder to shoulder round the start. */
const ring = (many = 8, far = 1): Body[] =>
  Array.from({ length: many }, (_, i) => {
    const turn = (2 * Math.PI * i) / many;
    return round(Math.sin(turn) * far, Math.cos(turn) * far);
  });

interface Going {
  push?: Push & { out?: boolean };
  players?: Body[];
  bodies?: Body[];
  from?: Place;
  was?: Passing;
  how?: Pace;
}

/** Goes on for so many seconds. Says where it was and how it passed after each tick. */
function go(seconds: number, { push = north, players = [], bodies = [], ...rest }: Going) {
  let now = { place: rest.from ?? start, passing: rest.was ?? AT_REST };
  return Array.from({ length: Math.round(seconds / TICK) }, () => {
    now = stepAmong(now.place, push, rest.how ?? pace, TICK, { bodies, players }, now.passing);
    return now;
  });
}
type Went = ReturnType<typeof go>;
const last = (went: Went) => went.at(-1) as Went[number];
const speeds = (went: Went) =>
  went.slice(1).map(({ place }, i) => {
    const before = (went[i] as Went[number]).place;
    return Math.hypot(place.x - before.x, place.z - before.z) / TICK;
  });
const throughFrom = (went: Went) =>
  went.findIndex(({ passing: { through } }) => through !== undefined);

describe('friends all round a player', () => {
  test('hold them at first, and let them through after they have pushed on for a while', () => {
    const went = go(5, { players: ring() });
    expect(
      Math.hypot(last(went.slice(0, 40)).place.x, last(went.slice(0, 40)).place.z),
    ).toBeLessThan(0.3);
    const seconds = throughFrom(went) * TICK;
    // It gets as far as the first of them before anyone is in its way.
    expect(seconds).toBeGreaterThan(1.3);
    expect(seconds).toBeLessThan(1.8);
    expect(last(went).place.z).toBeGreaterThan(2);
  });

  test('let them through whichever way they push', () => {
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, -1],
      [0.6, 0.8],
      [0.3, 0],
    ] as const) {
      const went = go(6, { players: ring(), push: { x, z, run: false } });
      expect(throughFrom(went) * TICK).toBeGreaterThan(1.3);
      expect(throughFrom(went) * TICK).toBeLessThan(2.7);
      const { place } = last(went);
      expect(place.x * x + place.z * z).toBeGreaterThan(0.3);
    }
  });

  test('are passed slowly at first, and at the full pace after two seconds', () => {
    const wall = Array.from({ length: 60 }, (_, i) => ring(8, 1 + i * 0.5)).flat();
    const went = go(6, { players: wall });
    const from = throughFrom(went);
    const through = speeds(went.slice(from));
    expect(through[0]).toBeCloseTo(1.5, 1);
    expect(through[30]).toBeCloseTo(2.25, 1);
    expect(through[70]).toBeCloseTo(3, 5);
  });

  test('are passed as slowly at first by one who runs, and by one who swims', () => {
    const run = { ...north, run: true };
    const was = { pushed: 0, clear: 0, through: 0 };
    const [first] = go(TICK, { push: run, players: ring(), was });
    expect((first?.place.z ?? 0) / TICK).toBeCloseTo(1.5, 5);
    const half = go(TICK, { push: run, players: ring(), was: { ...was, through: 1 } })[0];
    expect((half?.place.z ?? 0) / TICK).toBeCloseTo((1.5 + 8) / 2, 5);
  });

  test('are swum through at half the pace of a swim at first', () => {
    const pond = map.ponds[0] as (typeof map.ponds)[number];
    const from = { x: pond.x, z: pond.z, heading: 0 };
    const how = { ...pace, swimming: { metresPerSecond: 1.2, draughtMetres: 0.3 } };
    const speedAfter = (through: number) => {
      const [went] = go(TICK, { from, how, was: { pushed: 0, clear: 0, through } });
      return ((went?.place.z ?? 0) - from.z) / TICK;
    };
    expect(speedAfter(0)).toBeCloseTo(0.6, 5);
    expect(speedAfter(5)).toBeCloseTo(1.2, 5);
  });

  test('are solid again once the player has been clear of them for a moment', () => {
    const went = go(5, { players: ring() });
    const clear = went.findIndex(
      ({ place }, i) => i > throughFrom(went) && isClearOf(place, ring(), pace),
    );
    const solid = went.findIndex(({ passing }, i) => i > clear && passing.through === undefined);
    expect((solid - clear) * TICK).toBeCloseTo(0.5, 1);
    expect(last(went).passing).toEqual(AT_REST);
  });

  test('stay open through a short pause, and are solid again for one who really stops clear of them', () => {
    const was = { pushed: 0, through: 1, clear: 0.1 };
    const how = { push: STILL, players: ring(), was };
    const tapped = last(go(0.36, how)).passing;
    expect(tapped).toMatchObject({ through: 1, clear: 0.1 });
    // The next push goes on at the pace they had, and each pause counts anew.
    const next = last(go(TICK, { players: ring(12, 0.8), was: tapped })).passing;
    expect(next.through).toBeCloseTo(1 + TICK, 5);
    expect(last(go(0.36, { ...how, was: next })).passing.through).toBe(next.through);

    const stopped = last(go(0.45, how)).passing;
    expect(stopped.through).toBeUndefined();
    expect(stopped).toMatchObject({ pushed: 1.5, looked: 0, clear: 0 });
    expect(last(go(2.1, how)).passing).toBe(AT_REST);
  });

  test('let one who stood still among them go on through when they push again', () => {
    const was = { pushed: 0, through: 1, clear: 0 };
    const from = { x: 0, z: 0.9, heading: 0 };
    const stood = last(go(1, { push: STILL, players: ring(), was, from }));
    expect(stood.place).toEqual(from);
    expect(stood.passing).toEqual(was);
  });

  test.each([
    [0.4, 0.1],
    [0.7, 0.15],
    [1.2, 0.1],
    [0.2, 0.2],
    [0.3, 0.3],
  ])('let one through who taps instead of pushing on (%s s on, %s s off)', (on, off) => {
    let now = { place: start, passing: AT_REST };
    let seconds = 0;
    for (; seconds < 9 && Math.hypot(now.place.x, now.place.z) < 2; seconds += on + off) {
      now = last(go(on, { players: ring(), was: now.passing, from: now.place }));
      now = last(go(off, { push: STILL, players: ring(), was: now.passing, from: now.place }));
    }
    // Whoever taps half of the time needs twice as long for the pushing and for the way.
    expect(seconds).toBeLessThan(7);
  });

  test('forget little by little that one pushed who stands still, though someone has walked into them', () => {
    const how = { push: STILL, players: [round(0, 0.5)], was: { pushed: 1, clear: 0 } };
    // A short pause counts as pushing, and two seconds take it all, even from one who pushed as long as can be.
    expect(last(go(0.36, how)).passing.pushed).toBeCloseTo(1.36, 1);
    expect(last(go(1.2, how)).passing.pushed).toBeCloseTo(0.65, 1);
    expect(last(go(2.1, { ...how, was: { pushed: 1.5, clear: 0 } })).passing).toBe(AT_REST);
  });

  test('count each pause anew', () => {
    const paused = last(go(0.36, { push: STILL, was: { pushed: 1, clear: 0 } })).passing;
    // Someone holds them for a moment.
    const held = last(go(TICK, { players: ring(12, 0.8), was: paused })).passing;
    expect(held.pushed).toBeGreaterThan(paused.pushed);
    expect(
      last(go(0.1, { push: STILL, was: { ...held, pushed: 1 } })).passing.pushed,
    ).toBeGreaterThan(1);
  });

  test('hold one who mostly stands', () => {
    let now = { place: start, passing: AT_REST };
    for (let i = 0; i < 10; i++) {
      now = last(go(0.3, { players: ring(), was: now.passing, from: now.place }));
      expect(now.passing.through).toBeUndefined();
      now = last(go(1, { push: STILL, players: ring(), was: now.passing, from: now.place }));
    }
  });

  test('stay solid without the numbers for getting through', () => {
    const { passing: _, ...how } = pace;
    expect(throughFrom(go(5, { players: ring(), how }))).toBe(-1);
  });
});

test('nobody is let through a friend whom they can go round', () => {
  for (const x of [0, 0.1, -0.3]) {
    const long: Body = { ...round(x, 2), heading: Math.PI / 2, behind: 0.7, ahead: 0.7 };
    const went = go(4, { players: [long] });
    expect(throughFrom(went)).toBe(-1);
    expect(last(went).place.z).toBeGreaterThan(5);
  }
});

test('animals never let anyone through, not even one who is getting through friends', () => {
  expect(throughFrom(go(5, { bodies: ring() }))).toBe(-1);
  // Nor when a friend is near who isn't what holds them.
  const held = go(5, { bodies: ring(12, 0.8), players: [round(0, 1.6)] });
  expect(throughFrom(held)).toBe(-1);
  expect(last(held).passing.pushed).toBeLessThan(1);
  const animals = ring(28, 3.5);
  const went = go(6, { bodies: animals, players: ring() });
  expect(throughFrom(went)).toBeGreaterThan(0);
  for (const { place } of went) expect(isClearOf(place, animals, pace)).toBe(true);
});

test('a friend in front of nobody makes no difference', () => {
  const alone = go(1, {});
  expect(go(1, { players: [round(0, -20)] })).toEqual(alone);
  // The server says nothing about this to anyone who is at rest.
  expect(last(alone).passing).toBe(AT_REST);
});

describe('one who lets go inside a friend', () => {
  const friend: Body = { ...round(0, 0), behind: 1, ahead: 1 };
  const inside = { x: 0.2, z: 0.1, heading: 0 };
  const leave = (players: Body[], bodies: Body[] = [], from: Place = inside) => {
    const way = wayOutOf(from, pace, TICK, { players, bodies });
    if (!way) return undefined;
    const push = { ...way, run: false, out: true };
    return go(2, { push, players, bodies, from, was: { pushed: 0, through: 1, clear: 0 } });
  };

  test('comes out to the nearest side', () => {
    const went = leave([friend]) ?? [];
    const out = went.findIndex(({ place }) => isClearOf(place, [friend], pace));
    expect(went[out]?.place.x).toBeGreaterThan(0.7);
    expect(went[out]?.place.x).toBeLessThan(0.9);
    expect(went[out]?.passing).toEqual(AT_REST);
    // Gently, at less than a walk.
    expect(Math.max(...speeds(went))).toBeLessThan(1.6);
  });

  test('takes another way when an animal or a third player is in that one', () => {
    const beside = [round(0.95, -0.4), round(0.95, 0.4), round(0.95, 1.2)];
    for (const [players, bodies] of [
      [[friend], beside],
      [[friend, ...beside], []],
    ] as const) {
      const went = leave([...players], [...bodies], { ...inside, x: 0.1 }) ?? [];
      const clear = went.find(({ place }) => isClearOf(place, [...players, ...bodies], pace));
      expect(clear?.place.x).toBeLessThan(-0.7);
      for (const { place } of went)
        expect(isClearOf(place, beside, pace)).toBe(isClearOf({ ...inside, x: 0.1 }, beside, pace));
    }
  });

  test('never ends in a trunk', () => {
    const trunk = trunksNear(0, 0, 60)[0];
    if (!trunk) throw new Error('No tree stands there');
    // The friend stands against it, and the player is between the two.
    const near = { ...friend, x: trunk.x + trunk.keep + 0.7, z: trunk.z };
    const from = { x: trunk.x + trunk.keep + 0.41, z: trunk.z, heading: 0 };
    const went = leave([near], [], from) ?? [];
    expect(went.some(({ place }) => isClearOf(place, [near], pace))).toBe(true);
    for (const { place } of went)
      expect(Math.hypot(place.x - trunk.x, place.z - trunk.z)).toBeGreaterThan(trunk.keep + 0.399);
  });

  test('does not go through a third player, though that is the only way', () => {
    // Two long animals leave a lane, with one more at its end.
    const wall = { ...round(0.85, 0), behind: 5, ahead: 5 };
    const bodies = [wall, { ...wall, x: -0.85 }, round(0, -0.85)];
    const friend = round(0, 0);
    expect(wayOutOf(start, pace, TICK, { players: [friend], bodies })).toBeDefined();
    const players = [friend, round(0, 0.85)];
    expect(wayOutOf(start, pace, TICK, { players, bodies })).toBeUndefined();
  });

  test('stays where there is no free way', () => {
    expect(
      wayOutOf(start, pace, TICK, { players: [round(0, 0)], bodies: ring(12, 0.85) }),
    ).toBeUndefined();
  });
});

test('a player is clear of a friend whom they only touch, and not of one they are in', () => {
  expect(isClearOf({ ...start, x: 0.8 }, [round(0, 0)], pace)).toBe(true);
  expect(isClearOf({ ...start, x: 0.79 }, [round(0, 0)], pace)).toBe(false);
  expect(isClearOf(start, [], pace)).toBe(true);
});

describe('one who is held up', () => {
  const beside = [round(0, 1.2), round(0, -1.2)];
  const origin = { x: 0, z: 0 };
  const east: Push = { x: 1, z: 0, run: false };

  test('has begun to push, whichever way that is', () => {
    for (const push of [east, north]) {
      const players = [round(push.x * 0.85, push.z * 0.85)];
      const { passing, place } = last(go(TICK, { push, players }));
      expect(passing).toMatchObject({ pushed: TICK, at: origin, clear: 0 });
      expect(passing.alone).toMatchObject({ x: push.x * 0.1, z: push.z * 0.1 });
      expect(Object.keys(passing.at ?? {})).toEqual(['x', 'z']);
      expect(place.x * push.x + place.z * push.z).toBeLessThan(0.099);
    }
  });

  test('has got away once they are far enough from there, and not before', () => {
    const was = { pushed: 1, at: origin, alone: { x: 0, z: 4, heading: 0 }, clear: 0 };
    const went = go(1, { was, players: [round(0, -20)] });
    const away = went.findIndex(({ passing }) => passing === AT_REST);
    expect(went[away]?.place.z).toBeGreaterThan(2);
    expect(went[away - 1]?.place.z).toBeLessThan(2);
    expect(went[away - 1]?.passing.pushed).toBeGreaterThan(1.5);
  });

  test('has got away when the others have gone', () => {
    const was = { pushed: 1, at: origin, alone: { x: 0, z: 1, heading: 0 }, clear: 0 };
    expect(go(TICK, { was })[0]?.passing).toBe(AT_REST);
  });

  describe('and goes to and fro for long', () => {
    const patient = (alone: number, players: Body[], pushed = 3.45) => {
      const at = { x: 0, z: 0.1 };
      const was = { pushed, looked: pushed, at, alone: { x: alone, z: 0, heading: 0 }, clear: 0 };
      return throughFrom(go(0.4, { push: east, players, was }));
    };

    test('is let out from between two friends', () => {
      expect(patient(3.2, beside)).toBe(1);
      expect(patient(3.2, beside, 3)).toBe(-1);
    });

    test('is not let through one friend, nor when they would hardly be away without them', () => {
      expect(patient(3.2, beside.slice(0, 1))).toBe(-1);
      expect(patient(1.7, beside)).toBe(-1);
    });
  });

  test('is only looked at now and then, once they have pushed for long enough', () => {
    const players = ring(12, 0.8);
    const at = origin;
    const alone = { x: 0, z: 1, heading: 0 };
    const looked = go(1, { players, was: { pushed: 1.6, looked: 1.6, at, alone, clear: 0 } });
    expect(throughFrom(looked) * TICK).toBeCloseTo(0.5, 1);
    const first = go(1, { players, was: { pushed: 1, at, alone, clear: 0 } });
    expect(throughFrom(first) * TICK).toBeCloseTo(0.5, 1);
    expect(last(first.slice(0, throughFrom(first) + 1)).passing).toMatchObject({
      ...{ pushed: 0, looked: 0, through: 0, at, clear: 0 },
    });
    // Animals hold this one, and it is noted when that was looked at.
    const held = last(
      go(0.4, {
        bodies: players,
        players: [round(0, 9)],
        was: { pushed: 1.4, at, alone, clear: 0 },
      }),
    );
    expect(held.passing.looked).toBeCloseTo(1.5, 1);
  });

  test('finds others open for longer while they are still among them', () => {
    const slowly = { ...north, z: 0.2 };
    const was = { pushed: 0, through: 0, at: origin, clear: 0 };
    const solidAfter = (from: Place) => {
      const went = go(3, { push: slowly, was, from, players: [round(0, -20)] });
      return went.findIndex(({ passing }) => passing === AT_REST) * TICK;
    };
    expect(solidAfter(start)).toBeCloseTo(2, 1);
    expect(solidAfter({ ...start, z: 2.1 })).toBeCloseTo(0.5, 1);
  });

  test('is let through friends on the way they want, and not through those beside it', () => {
    const cup = ring(24, 1.4).filter(({ z }) => z > 0.6);
    const was = { pushed: 1.6, at: { x: 1.2, z: -1.5 }, clear: 0 };
    const through = (x: number, z: number, push: Push) =>
      throughFrom(go(TICK, { was: { ...was, alone: { x, z, heading: 0 } }, players: cup, push }));
    expect(through(1.2, 1, north)).toBe(0);
    expect(through(4, -1.5, east)).toBe(-1);
  });
});
