import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { addLegs } from '../../builder/shaping.ts';
import { onTheMove, type SeenBody, type SeenLeg } from '../../testing/on-the-move.ts';
import { legOverlap } from '../overlap.ts';

const valley = theValley();
const EAST = Math.PI / 2;
const FRAME = 1 / 60;

const withTail = (length: number, design: Design = starter) =>
  change(design, (d) => {
    for (const tail of partsOf(d, 'tail')) tail.length = length;
  });
const withLegs = (rear: number, front = rear, design: Design = starter) =>
  change(design, (d) => {
    const [behind, ahead] = partsOf(d, 'leg');
    if (behind) behind.length = rear;
    if (ahead) ahead.length = front;
  });
const onTwo = (design: Design) =>
  change(design, (d) => {
    const [, front] = partsOf(d, 'leg');
    d.parts = d.parts.filter(({ id, on }) => id !== front?.id && on !== front?.id);
  });
const crocodile = withTail(1000);
const hopper = onTwo(withTail(1000));
const frog = onTwo(starter);
const longRear = withLegs(700, 350);
const turtle = change(withLegs(330), (d) => {
  for (const segment of d.spine.slice(0, 6)) Object.assign(segment, { width: 640, length: 125 });
});
const tall = withLegs(950);

/** Swims across the river for a few seconds, once it has got going. */
function swims(design: Design, seconds = 5) {
  const body = onTheMove(design, {
    groundAt: valley.groundAt,
    waterAt: valley.surfaceAt,
    from: { x: 32, z: 0, heading: EAST },
  });
  body.go(2.5, EAST, true);
  return body.go(seconds, EAST, true);
}

const range = (numbers: number[]) => Math.max(...numbers) - Math.min(...numbers);
const long = ({ out, up, ahead }: SeenLeg) => Math.hypot(out, up, ahead);
/** One leg, in every frame. */
const legOf = (seen: SeenBody[], end: SeenLeg['end'], side: SeenLeg['side'] = 'left') =>
  seen.map(({ legs }) => legs.find((leg) => leg.end === end && leg.side === side) as SeenLeg);
/** The share of the time that a foot goes back, of all the time that it moves. */
const pushingShare = (leg: SeenLeg[]) => {
  const steps = leg.slice(1).map(({ ahead }, i) => ahead - (leg[i] as SeenLeg).ahead);
  const least = range(leg.map(({ ahead }) => ahead)) / 200;
  const back = steps.filter((step) => step < -least).length;
  return back / (back + steps.filter((step) => step > least).length);
};

test.each<[string, Design, SeenLeg['end']]>([
  ['the first creature', starter, 'front'],
  ['a tall one', tall, 'front'],
  ['one on two legs', frog, 'rear'],
  ['one with long rear legs', longRear, 'rear'],
  ['a wide one on short legs', turtle, 'front'],
])('%s pushes back faster than it brings its feet forward again', (_, design, end) => {
  expect(pushingShare(legOf(swims(design), end))).toBeLessThan(0.45);
});

describe.each<[string, Design]>([
  ['the first creature', starter],
  ['a tall one', tall],
])('%s paddles like a dog', (_, design) => {
  const seen = swims(design);

  test.each(['rear', 'front'] as const)('with %s legs that fold up on their way ahead', (end) => {
    const leg = legOf(seen, end);
    const longest = Math.max(...leg.map(long));
    expect(Math.min(...leg.map(long))).toBeLessThan(longest * 0.65);
    // A little to the side, as no walking leg goes.
    expect(Math.max(...leg.map(({ out }) => out))).toBeGreaterThan(longest * 0.2);
  });

  test('with front feet that reach far ahead near the surface, and small strokes of the rear ones', () => {
    const [front, rear] = [legOf(seen, 'front'), legOf(seen, 'rear')];
    const longest = Math.max(...front.map(long));
    const reaches = front.reduce((most, leg) => (leg.ahead > most.ahead ? leg : most));
    expect(reaches.ahead).toBeGreaterThan(longest * 0.8);
    expect(reaches.up).toBeGreaterThan(-longest * 0.4);
    const sweeps = (leg: SeenLeg[]) => range(leg.map(({ ahead }) => ahead));
    expect(sweeps(rear)).toBeLessThan(sweeps(front) * 0.65);
    // Never stretched out behind, as at the end of a stride.
    for (const { ahead } of rear) expect(ahead).toBeGreaterThan(-longest * 0.45);
  });

  test('with its nose up and its rump low', () => {
    for (const { back } of seen) {
      const [rump, chest] = [back[0], back[4]] as [SeenBody['head'], SeenBody['head']];
      expect(chest.y - rump.y).toBeGreaterThan(0.05);
    }
  });
});

describe.each<[string, Design]>([
  ['one on two legs', frog],
  ['one with long rear legs', longRear],
])('%s kicks like a frog', (_, design) => {
  const seen = swims(design);
  const [left, right] = [legOf(seen, 'rear', 'left'), legOf(seen, 'rear', 'right')];

  test('with both rear legs at once', () => {
    const apart = left.map(({ ahead }, i) => Math.abs(ahead - (right[i] as SeenLeg).ahead));
    expect(Math.max(...apart)).toBeLessThan(0.02);
  });

  test('knees drawn up, feet out in an arc, and then legs that trail behind it', () => {
    const longest = Math.max(...left.map(long));
    expect(Math.min(...left.map(long))).toBeLessThan(longest * 0.6);
    expect(Math.max(...left.map(({ out }) => out))).toBeGreaterThan(longest * 0.4);
    const trails = left.filter(({ ahead, out }) => ahead < -0.85 * longest && out < 0.2 * longest);
    expect(trails.length / left.length).toBeGreaterThan(0.3);
  });

  test('shooting ahead at the kick, and never far from its place', () => {
    const speeds = seen
      .slice(1)
      .map(({ back }, i) => ((back[4]?.x ?? 0) - (seen[i]?.back[4]?.x ?? 0)) / FRAME);
    const mean = speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;
    expect(Math.max(...speeds)).toBeGreaterThan(mean * 1.25);
    expect(Math.min(...speeds)).toBeGreaterThan(0);
    const off = seen.map(({ back }, i) => (back[4]?.x ?? 0) - mean * i * FRAME);
    expect(range(off)).toBeLessThan(0.3);
  });
});

test('a wide body on short legs rows, with its feet far out to the sides', () => {
  const leg = legOf(swims(turtle), 'front');
  const longest = Math.max(...leg.map(long));
  for (const { out, up } of leg) {
    expect(out).toBeGreaterThan(longest * 0.35);
    expect(up).toBeGreaterThan(-longest * 0.5);
  }
  // Higher on its way ahead than as it pushes.
  const steps = leg.slice(1).map((now, i) => ({ ...now, by: now.ahead - (leg[i]?.ahead ?? 0) }));
  const height = (way: number) => {
    const ups = steps.filter(({ by }) => by * way > 0.002).map(({ up }) => up);
    return ups.reduce((sum, up) => sum + up, 0) / ups.length;
  };
  expect(height(1)).toBeGreaterThan(height(-1) + longest * 0.05);
});

test('a body with a long tail lies in the water, with little more than its head and upper back dry', () => {
  // The river is at 0.
  for (const { back, tail, head } of swims(crocodile)) {
    for (const joint of back.slice(0, 5)) expect(joint.y).toBeLessThan(0);
    for (const joint of tail) expect(joint.y).toBeLessThan(0.02);
    expect(head.y).toBeGreaterThan(0);
  }
});

describe.each<[string, Design]>([
  ['on four legs', crocodile],
  ['on two', hopper],
])('with a long tail, a body %s', (_, design) => {
  test('keeps its legs still along its sides, and lets the tail push', () => {
    const seen = swims(design);
    for (const end of new Set(seen[0]?.legs.map((leg) => leg.end))) {
      const leg = legOf(seen, end);
      expect(range(leg.map(({ ahead }) => ahead))).toBeLessThan(0.05);
      for (const one of leg) expect(one.ahead).toBeLessThan(-0.7 * long(one));
    }
  });

  test('puts out the legs on the side that it turns to', () => {
    const body = onTheMove(design, {
      groundAt: valley.groundAt,
      waterAt: valley.surfaceAt,
      from: { x: 45, z: 150, heading: 0 },
    });
    body.go(3, 0, true);
    // To its left.
    const seen = body.go(0.7, EAST, true);
    const most = (side: SeenLeg['side']) =>
      Math.max(...legOf(seen, 'rear', side).map(({ out }) => out));
    expect(most('left')).toBeGreaterThan(most('right') + 0.08);
  });
});

test.each<[string, Design]>([
  ['the first creature', starter],
  ['one with a long tail', crocodile],
  ['one on two legs', frog],
  ['a wide one on short legs', turtle],
])(
  '%s treads the water with its feet out to the sides while it stays in one place',
  (_, design) => {
    const body = onTheMove(design, {
      groundAt: valley.groundAt,
      waterAt: valley.surfaceAt,
      from: { x: 34, z: 0, heading: EAST },
    });
    body.go(3);
    const seen = body.go(5);
    for (const { legs } of seen)
      for (const leg of legs) expect(leg.out).toBeGreaterThan(0.4 * long(leg));
    expect(range(legOf(seen, 'rear').map(({ ahead }) => ahead))).toBeGreaterThan(0.03);
  },
);

/** With one more pair of legs, or two, as a child adds them in the builder. */
const withPairs = (more: number, design: Design) =>
  Array.from({ length: more }).reduce<Design>((body) => addLegs(body)?.design ?? body, design);
const longRearOf = (design: Design) =>
  change(design, (d) => {
    const rear = Math.min(...partsOf(d, 'leg').map(({ along }) => along));
    for (const leg of partsOf(d, 'leg')) leg.length = leg.along === rear ? 700 : 350;
  });
/** How far a leg reaches into the leg beside it on the same side, or into the body, in metres. */
const reachesInto = (seen: SeenBody[], what: 'leg' | 'body') => {
  let most = Number.NEGATIVE_INFINITY;
  for (const { volumes } of seen) {
    const others = volumes.filter(({ limb }) => (limb !== undefined) === (what === 'leg'));
    for (const one of volumes)
      for (const other of others) most = Math.max(most, legOverlap(one, other));
  }
  return most;
};

describe.each([
  ['six', 1],
  ['eight', 2],
])('on %s legs', (_, more) => {
  const bodies: [string, Design][] = [
    ['the first creature', withPairs(more, starter)],
    ['a wide one on short legs', withPairs(more, turtle)],
    ['one with a long tail', withPairs(more, crocodile)],
    ['one with long rear legs', longRearOf(withPairs(more, starter))],
  ];
  test.each(bodies)('%s keeps its legs clear of each other through whole strokes', (_, design) => {
    const seen = swims(design, 4);
    expect(seen[0]?.legs).toHaveLength(4 + 2 * more);
    // As much as the builder lets legs overlap in a body that stands.
    expect(reachesInto(seen, 'leg')).toBeLessThan(0.02);
  });

  test.each(bodies)(
    '%s keeps its feet under water, also those beside its raised neck',
    (_, design) => {
      for (const { feet } of swims(design, 4))
        for (const { x, z, up } of feet) expect(valley.groundAt(x, z).height + up).toBeLessThan(0);
    },
  );

  test.each(bodies.slice(0, 2))(
    '%s moves its pairs one after another, from the back',
    (_, design) => {
      const seen = swims(design, 4);
      const left = (seen[0] as SeenBody).legs
        .map(({ side }, i) => ({ side, i }))
        .filter(({ side }) => side === 'left')
        .map(({ i }) => ({
          at: seen[0]?.volumes.filter(({ of }) => of === 'thigh')[i]?.from.z ?? 0,
          i,
        }))
        .sort((a, b) => a.at - b.at)
        .map(({ i }) => seen.map(({ legs }) => (legs[i] as SeenLeg).ahead));
      // How far off one is from the other, a frame later.
      const off = (first: number[], next: number[]) =>
        first
          .slice(0, -1)
          .reduce((sum, ahead, i) => sum + (ahead - (next[i + 1] as number)) ** 2, 0);
      const [behind, ...others] = left.map((all) => {
        const mean = all.reduce((sum, ahead) => sum + ahead, 0) / all.length;
        return all.map((ahead) => (ahead - mean) / range(all));
      }) as [number[], ...number[][]];
      let last = behind;
      for (const next of others) {
        expect(off(last, next)).toBeLessThan(off(next, last));
        last = next;
      }
    },
  );
});

test.each<[string, Design]>([
  ['one with a long tail', crocodile],
  ['one with long rear legs', longRear],
])('%s holds its folded legs against its body, not in it', (_, design) => {
  expect(reachesInto(swims(design), 'body')).toBeLessThan(0.03);
});
