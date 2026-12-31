import type { Design } from '@terrain/shared/design/format.ts';
import { nearestValid } from '@terrain/shared/design/nearest.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { change, partsOf, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { type Quaternion, Vector3 } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { heavy, heavyWithoutLegs } from '../testing/moving/different.ts';
import { bodyShape } from './body-shape.ts';
import { quickStanding } from './standing.ts';
import { Stroll } from './strolling.ts';

const FRAME = 1 / 60;
const PACE = { walkMetresPerSecond: 3, runMetresPerSecond: 8 };
const flat = () => ({ height: 0 });
const legless = withoutParts(starter, 'leg', 'foot');

interface Going {
  /** Which way it is pushed. Without one it stands. */
  heading?: number;
  run?: boolean;
}
interface Seen {
  /** From the rump to the neck. */
  back: Vector3[];
  /** From the root to the tip. */
  tail: Vector3[];
  head: { at: Vector3; faces: number };
  feet: { at: Vector3; radius: number }[];
  volumes: Volume[];
  /** Where the pieces' own space is in the world. */
  space: { at: Vector3; turn: Quaternion };
  place: Place;
}

interface Life {
  calm?: boolean;
  frame?: number;
  groundAt?: (x: number, z: number) => { height: number };
}

/** A creature in the world, moved as the server would. */
function creature(design: Design, { calm = false, frame = FRAME, groundAt = flat }: Life = {}) {
  // Always the same number, so that every test sees the same glances.
  const stroll = new Stroll(quickStanding(design), { calm, random: () => 0.8 });
  let place: Place = { x: 0, z: 0, heading: 0 };
  const look = (): Seen => {
    const inWorld = ({ x, y, z }: { x: number; y: number; z: number }) =>
      new Vector3(x, y, z).applyQuaternion(stroll.turn).add(stroll.at);
    const all = (kind: Volume['of']) => stroll.volumes.filter(({ of }) => of === kind);
    const joints = (pieces: Volume[]) =>
      pieces.length > 0
        ? [pieces[0] as Volume].map(({ from }) => from).concat(pieces.map(({ to }) => to))
        : [];
    const [skull] = all('head') as [Volume];
    const [from, to] = [inWorld(skull.from), inWorld(skull.to)];
    return {
      back: joints(all('trunk')).map(inWorld),
      tail: joints(all('tail')).map(inWorld),
      head: { at: from, faces: Math.atan2(to.x - from.x, to.z - from.z) },
      feet: all('foot').map((foot) => ({
        at: inWorld(foot.from),
        radius: foot.fromRadius * foot.tall,
      })),
      volumes: stroll.volumes,
      space: { at: stroll.at.clone(), turn: stroll.turn.clone() },
      place,
    };
  };
  /** Goes on like this, and gives what is seen in every frame. */
  const go = (seconds: number, { heading, run = false }: Going = {}): Seen[] =>
    Array.from({ length: Math.round(seconds / frame) }, () => {
      const push =
        heading === undefined
          ? { x: 0, z: 0, run }
          : { x: Math.sin(heading), z: Math.cos(heading), run };
      place = walk(place, push, PACE, frame);
      stroll.go(frame, place, groundAt);
      return look();
    });
  stroll.go(frame, place, groundAt);
  return { go };
}

const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
const middle = <T>(list: T[]) => list[Math.floor(list.length / 2)] as T;
const last = <T>(list: T[]) => list.at(-1) as T;
const flatApart = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
/** Which way a line of joints goes at its end, seen from above. */
const endsToward = (joints: Vector3[]) => {
  const [a, b] = joints.slice(-2) as [Vector3, Vector3];
  return Math.atan2(b.x - a.x, b.z - a.z);
};
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

const shortTailed = change(strider, (d) => {
  for (const tail of partsOf(d, 'tail')) tail.length = 400;
});
const legged: [string, Design][] = [
  ['two legs', strider],
  ['four legs', starter],
  ['six legs', trundler],
];

describe.each(legged)('a body on %s', (_, design) => {
  test.each([
    ['walks', false],
    ['runs', true],
  ])('carries its weight as it %s: its back rises, sinks and sways', (_, run) => {
    // With a long tail, two legs hop at a run, and then it has no reason to sway: see `running.test.ts`.
    const body = run && design === strider ? shortTailed : design;
    const seen = creature(body).go(4, { heading: 0, run }).slice(120);
    const hips = seen.map(({ back }) => back[0] as Vector3);
    expect(spread(hips.map(({ y }) => y))).toBeGreaterThan(0.012);
    expect(spread(hips.map(({ x }) => x))).toBeGreaterThan(0.012);
  });

  test('keeps its head steadier than its back', () => {
    const seen = creature(design).go(4, { heading: 0 }).slice(120);
    const height = (at: (one: Seen) => Vector3) => spread(seen.map((one) => at(one).y));
    const back = Math.max(...design.spine.map((_, i) => height((one) => one.back[i] as Vector3)));
    expect(height(({ head }) => head.at)).toBeLessThan(back * 0.8);
  });

  test('looks around, breathes and shifts its weight when it stands, on feet that stay', () => {
    const { go } = creature(design);
    go(1, { heading: 0 });
    go(2);
    const seen = go(8);
    expect(spread(seen.map(({ head }) => head.faces))).toBeGreaterThan(0.15);
    expect(spread(seen.map(({ back }) => middle(back).x))).toBeGreaterThan(0.004);
    const chest = seen.map(({ volumes }) => middle(volumes.filter(({ of }) => of === 'trunk')));
    expect(spread(chest.map(({ fromRadius }) => fromRadius))).toBeGreaterThan(0.002);
    for (const [i, one] of seen.entries()) {
      const before = seen[i - 1];
      one.feet.forEach(({ at }, n) => {
        expect(at.distanceTo(before?.feet[n]?.at ?? at)).toBeLessThan(0.0005);
      });
      // Nobody would see less than this, and half a second without any of it looks frozen.
      const then = seen[i - 30];
      if (then) expect(JSON.stringify(one.volumes)).not.toBe(JSON.stringify(then.volumes));
    }
  });
});

test('a tail swings a little by itself while its body stands', () => {
  const seen = creature(strider).go(8);
  const swings = seen.map(({ back, tail }) =>
    wrap(endsToward(tail) + Math.PI - endsToward(back.slice(0, 2))),
  );
  expect(spread(swings)).toBeGreaterThan(0.1);
});

describe('in a turn', () => {
  /**
   * Goes ahead, then to its left or its right, and gives what is seen while it turns. Both ways count, since it may
   * happen to glance toward one of them.
   */
  const turning = (design: Design, way: number) => {
    const { go } = creature(design);
    go(2, { heading: 0 });
    return go(1, { heading: (way * Math.PI) / 2 });
  };
  const LEFT = 1;
  const RIGHT = -1;

  test.each(legged)(
    'a body on %s turns its head first, and the tip of its tail last, to either side',
    (_, design) => {
      for (const way of [LEFT, RIGHT]) {
        const early = turning(design, way)[12] as Seen;
        const back = wrap(endsToward(early.back.slice(0, 2)));
        expect(way * wrap(early.head.faces - back)).toBeGreaterThan(0.15);
        if (early.tail.length === 0) continue;
        // A tail points backward, so it is turned round to compare it.
        const tip = wrap(endsToward(early.tail) + Math.PI);
        expect(way * wrap(tip - back)).toBeLessThan(-0.1);
      }
    },
  );

  test.each(legged)('a body on %s bends its back into it', (_, design) => {
    /** How far the second piece of its back is turned from the first. Further on, the neck turns too, to look. */
    const bent = (way: number) => {
      const seen = turning(design, way).slice(6, 24);
      const bends = seen.map(({ back }) =>
        wrap(endsToward(back.slice(0, 3)) - endsToward(back.slice(0, 2))),
      );
      return bends.reduce((sum, bend) => sum + bend, 0) / bends.length;
    };
    // Its steps twist it the same in both turns, so what is left between them is the bend.
    expect((bent(LEFT) - bent(RIGHT)) / 2).toBeGreaterThan(0.08);
  });

  test('a tail goes on moving after its body has stopped', () => {
    const { go } = creature(strider);
    go(2, { heading: 0, run: true });
    go(0.3, { heading: Math.PI / 2, run: true });
    const seen = go(1).slice(20, 45);
    // Seen from its back, so that a tail that is only carried along does not count.
    const swings = seen.map(({ back, tail }) =>
      wrap(endsToward(tail) + Math.PI - endsToward(back.slice(0, 2))),
    );
    expect(spread(swings)).toBeGreaterThan(0.05);
  });
});

describe('the size of a part shows in how it moves', () => {
  const sized = (type: 'head' | 'tail', length: number, width: number) =>
    change(starter, (d) => {
      for (const part of partsOf(d, type)) Object.assign(part, { length, width });
    });

  test('a long tail swings to and fro more slowly than a short one', () => {
    /** How often its first piece changes the way it swings, in half a minute of standing. */
    const turns = (length: number) => {
      const swings = creature(sized('tail', length, 190))
        .go(30)
        .map(({ back, tail }) =>
          wrap(endsToward(tail.slice(0, 2)) + Math.PI - endsToward(back.slice(0, 2))),
        );
      const ways = swings.slice(1).map((swing, i) => Math.sign(swing - (swings[i] ?? 0)));
      return ways.slice(1).filter((way, i) => way !== ways[i]).length;
    };
    expect(turns(2400)).toBeLessThan(turns(300) * 0.7);
  });

  test('a long tail takes longer to come round after a turn', () => {
    /** Frames until the tip points the way the body has turned, for good. */
    const late = (length: number) => {
      const { go } = creature(sized('tail', length, 190), { calm: true });
      go(1.5, { heading: 0 });
      const seen = go(4, { heading: Math.PI / 2 });
      return seen.findLastIndex(({ tail }) => {
        const tip = wrap(endsToward(tail) + Math.PI);
        return Math.abs(wrap(tip - Math.PI / 2)) > 0.15;
      });
    };
    expect(late(2400)).toBeGreaterThan(late(300) * 1.3);
  });

  test('a big head is heavier: it turns later than a small one', () => {
    /** How far it looks into a turn that has just begun, seen from its body. */
    const ahead = (length: number, width: number) => {
      const { go } = creature(sized('head', length, width));
      go(2, { heading: 0 });
      const { head, place } = last(go(0.15, { heading: Math.PI / 2 }));
      return wrap(head.faces - place.heading);
    };
    // In radians. This early, all of them are still behind the way the body will face.
    const usual = ahead(360, 360);
    expect(ahead(600, 500)).toBeLessThan(usual - 0.06);
    expect(ahead(600, 360)).toBeLessThan(usual - 0.02);
    expect(ahead(120, 120)).toBeGreaterThan(usual + 0.06);
  });
});

describe('a body without legs', () => {
  const long: [string, Design][] = [
    ['a long one', ribbon],
    ['a round one', legless],
  ];

  test.each(long)('winds as it goes, also when it is %s', (_, design) => {
    const seen = creature(design).go(4, { heading: 0 }).slice(120);
    for (const at of [0, 0.5, 1])
      expect(
        spread(seen.map(({ back }) => back[Math.round(at * (back.length - 1))]?.x ?? 0)),
      ).toBeGreaterThan(0.06);
  });

  test.each(long)(
    'passes with every part over the track that its front laid, give or take half its width, also through turns: %s',
    (_, design) => {
      const { go } = creature(design);
      const seen = [
        ...go(2, { heading: 0 }),
        ...go(1.2, { heading: 1 }),
        ...go(1.2, { heading: -0.6 }),
        ...go(1, { heading: 0.2, run: true }),
      ];
      const track = seen.map(({ back }) => last(back));
      const away = (joint: Vector3) =>
        Math.min(
          ...track.slice(1).map((to, i) => {
            const from = track[i] as Vector3;
            const line = to.clone().sub(from).setY(0);
            const off = joint.clone().sub(from).setY(0);
            const share = Math.min(1, Math.max(0, off.dot(line) / (line.lengthSq() || 1)));
            return off.addScaledVector(line, -share).length();
          }),
        );
      for (const { back, tail } of seen.slice(120))
        for (const joint of [...back, ...tail]) expect(away(joint)).toBeLessThan(0.12);
    },
  );

  test('lies still where it stopped, except for its head and its breath', () => {
    const { go } = creature(ribbon);
    go(2, { heading: 0.4 });
    const seen = go(3).slice(60);
    const [first, final] = [seen[0] as Seen, last(seen)];
    final.tail.forEach((joint, i) => {
      expect(joint.distanceTo(first.tail[i] as Vector3)).toBeLessThan(0.01);
    });
    expect(spread(seen.map(({ head }) => head.faces))).toBeGreaterThan(0.1);
  });

  test('stays stretched out, and never jumps, when it is tapped the other way', () => {
    for (let lead = 1.5; lead < 2.5; lead += 0.1) {
      const { go } = creature(ribbon);
      const ahead = go(lead, { heading: 0.4, run: true });
      const seen = [last(ahead), ...go(0.1, { heading: 0.4 + Math.PI, run: true }), ...go(2)];
      seen.slice(1).forEach(({ back, tail }, i) => {
        const before = seen[i] as Seen;
        [...back, ...tail].forEach((joint, n) => {
          const was = [...before.back, ...before.tail][n] as Vector3;
          expect(joint.distanceTo(was)).toBeLessThan(0.5);
        });
      });
      const { head, tail } = last(seen);
      expect(flatApart(head.at, last(tail))).toBeGreaterThan(1.5);
    }
  });
});

describe('with reduced motion', () => {
  const sideways = (design: Design, calm: boolean) => {
    const seen = creature(design, { calm }).go(4, { heading: 0 }).slice(120);
    return spread(seen.map(({ back }) => (back[0] as Vector3).x));
  };

  test.each(legged)('a body on %s walks without any sway', (_, design) => {
    expect(sideways(design, true)).toBeLessThan(0.002);
  });

  test('a standing body still looks around, but less far', () => {
    const looks = (calm: boolean) =>
      spread(
        creature(starter, { calm })
          .go(8)
          .map(({ head }) => head.faces),
      );
    expect(looks(true)).toBeGreaterThan(0.1);
    expect(looks(true)).toBeLessThan(looks(false) * 0.7);
  });

  test('a body without legs still winds, but less', () => {
    const [calm, usual] = [sideways(ribbon, true), sideways(ribbon, false)];
    expect(calm).toBeGreaterThan(0.03);
    expect(calm).toBeLessThan(usual * 0.7);
  });
});

/** Runs, turns round, stops and goes on, so that everything about it is thrown about. */
const roughly = (go: ReturnType<typeof creature>['go']) => [
  ...go(1, { heading: 0, run: true }),
  ...go(0.6, { heading: Math.PI, run: true }),
  ...go(0.5),
  ...go(0.6, { heading: -1.5 }),
];

test('any body stays in one piece, however it is thrown about', async () => {
  const long = ({ from, to }: Volume) => Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const apart = (a: Volume['to'], b: Volume['to']) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const isWhole = (design: Design) => {
    const standing = quickStanding(design).volumes;
    let [stretched, torn, thinnest] = [0, 0, 1];
    for (const { volumes } of roughly(creature(design).go))
      volumes.forEach((one, i) => {
        const rest = long(standing[i] as Volume);
        // Never less than a number, so that one that isn't a number is noticed too.
        stretched = Math.max(stretched, Math.abs(long(one) - rest) / (rest + 0.4));
        thinnest = Math.min(thinnest, one.fromRadius, one.toRadius);
        const next = volumes[i + 1];
        if (one.of === next?.of && (one.of === 'trunk' || one.of === 'tail'))
          torn = Math.max(torn, apart(one.to, next.from));
      });
    expect(stretched).toBeLessThan(0.001);
    expect(torn).toBeLessThan(1e-6);
    expect(thinnest).toBeGreaterThan(0);
  };
  for (const [, design] of legged) isWhole(design);
  await fc.assert(fc.property(randomDesign, isWhole), randomRuns(40));
});

test.each([...legged, ['no legs', ribbon] as const])(
  'a body with %s moves the same however long the frames take',
  (_, design) => {
    const after = (frame: number) => {
      const { go } = creature(design, { frame });
      go(1.2, { heading: 0 });
      return last(go(0.6, { heading: 0.8 }));
    };
    const usual = after(1 / 60);
    for (const frame of [1 / 30, 1 / 20, 1 / 10]) {
      const { back, tail } = after(frame);
      const joints = [...usual.back, ...usual.tail];
      [...back, ...tail].forEach((joint, i) => {
        expect(joint.distanceTo(joints[i] as Vector3)).toBeLessThan(0.08);
      });
    }
  },
);

test('a body as long as it gets can turn round without a kink in its back', () => {
  const long = nearestValid(
    change(starter, (d) => {
      for (const segment of d.spine) segment.length = 330;
    }),
  ).design;
  for (const { back } of roughly(creature(long).go))
    back.slice(2).forEach((joint, i) => {
      const [a, b] = [back[i] as Vector3, back[i + 1] as Vector3];
      const bend = b.clone().sub(a).angleTo(joint.clone().sub(b));
      expect(bend).toBeLessThan(0.6);
    });
});

/** Square centimetres of the skin of the back, the tail and the head that is turned inside out, which nobody sees. */
function tornSkin(design: Design, volumes: Volume[]) {
  const onlyHead = { ...design, parts: design.parts.filter(({ type }) => type === 'head') };
  const trunk = volumes.filter(({ limb }) => limb === undefined);
  const { positions, normals, index } = bodyShape(onlyHead, trunk, 'high');
  const corner = (of: Float32Array, i: number) =>
    new Vector3().fromArray(of, 3 * (index[i] as number));
  let torn = 0;
  for (let i = 0; i < index.length; i += 3) {
    const from = corner(positions, i);
    const [a, b] = [corner(positions, i + 1).sub(from), corner(positions, i + 2).sub(from)];
    const faces = a.cross(b);
    const outward = corner(normals, i)
      .add(corner(normals, i + 1))
      .add(corner(normals, i + 2));
    if (faces.dot(outward) < 0) torn += (faces.length() / 2) * 1e4;
  }
  return torn;
}

test.each([
  ['a usual rear end', starter],
  ['a very large rear end', heavy],
  ['a very large rear end and no legs', heavyWithoutLegs],
])('the skin of a body with %s stays whole while it moves', (_, design) => {
  const { go } = creature(design);
  const seen = [
    ...go(1.5, { heading: 0 }),
    ...go(0.7, { heading: 1.2 }),
    ...go(1, { heading: 0, run: true }),
    ...go(0.5),
  ];
  const torn = seen.filter((_, i) => i % 3 === 0).map((one) => tornSkin(design, one.volumes));
  // A fold as large as a coin, where the whole skin is over a square metre.
  expect(Math.max(...torn)).toBeLessThan(5);
});

test.each(
  [
    [200, 360],
    [300, 500],
    [200, 500],
    [80, 500],
    [80, 360],
    [600, 500],
    [600, 60],
    [80, 60],
  ].flatMap(([length, width]) =>
    (['round', 'long'] as const).map((style) => ({ length, width, style })),
  ),
)('the skin of a $style head of $length by $width mm is whole, also while it moves', (size) => {
  for (const body of [starter, legless]) {
    const design = change(body, (d) => {
      for (const head of partsOf(d, 'head')) Object.assign(head, size);
    });
    const { go } = creature(design);
    const seen = [...go(0.5), ...go(0.7, { heading: 1.2 })].filter((_, i) => i % 6 === 0);
    const torn = seen.map((one) => tornSkin(design, one.volumes));
    expect(Math.max(...torn)).toBeLessThan(5);
  }
});

test('the skin of a body with a very short piece between long ones is whole', () => {
  const uneven = nearestValid(
    change(starter, (d) => {
      d.spine.forEach((segment, i) => {
        Object.assign(segment, { length: i === 4 ? 40 : 330, width: 350, bend: 0 });
      });
    }),
  ).design;
  expect(tornSkin(uneven, quickStanding(uneven).volumes)).toBeLessThan(5);
});

const SLOPES: [string, NonNullable<Life['groundAt']>][] = [
  ['level ground', flat],
  ['a slope up', (_x, z) => ({ height: z * 0.3 })],
  ['a slope to the side', (x) => ({ height: x * 0.3 })],
];

describe.each(SLOPES)('on %s', (_, groundAt) => {
  /** How far the underside of every joint of the back and the tail is above the ground, from the neck to the tip. */
  const gaps = (volumes: Volume[], { at, turn }: { at: Vector3; turn: Quaternion }) => {
    const upright = new Vector3(0, 1, 0).applyQuaternion(turn);
    const above = ({ x, y, z }: Volume['to'], radius: number) => {
      const spot = new Vector3(x, y, z).applyQuaternion(turn).add(at);
      return (spot.y - groundAt(spot.x, spot.z).height) * upright.y - radius;
    };
    const pieces = (kind: Volume['of']) => volumes.filter(({ of }) => of === kind);
    return [
      ...pieces('trunk')
        .toReversed()
        .map((one) => ({
          gap: above(one.from, one.fromRadius * one.tall),
          thick: one.fromRadius,
        })),
      ...pieces('tail').map((one) => ({ gap: above(one.to, one.toRadius), thick: one.toRadius })),
    ];
  };
  const seenGaps = (design: Design) => {
    const { go } = creature(design, { groundAt });
    return [...go(2, { heading: 0.3 }), ...go(1, { heading: 1.5, run: true }), ...go(1)]
      .slice(60)
      .map(({ volumes, space }) => gaps(volumes, space));
  };

  test.each([
    ['a long one', ribbon],
    ['a round one', legless],
  ])(
    'a body without legs lies on the ground with its thickest and its thinnest part: %s',
    (_, design) => {
      for (const joints of seenGaps(design)) {
        const thickest = joints.reduce((a, b) => (b.thick > a.thick ? b : a));
        const tip = last(joints);
        expect(Math.abs(thickest.gap)).toBeLessThan(0.03);
        expect(Math.abs(tip.gap)).toBeLessThan(0.03);
      }
    },
  );

  test.each([
    ['with legs', heavy],
    ['without legs', heavyWithoutLegs],
  ])('a very large rear end never sinks into the ground: %s', (_, design) => {
    const lowest = seenGaps(design).flatMap((joints) => joints.map(({ gap }) => gap));
    // A deep breath makes it a little wider than it is at rest.
    expect(Math.min(...lowest)).toBeGreaterThan(-0.035);
  });
});
