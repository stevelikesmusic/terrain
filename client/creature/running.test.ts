import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import { grazer } from '../../server/animals/designs/grazer.ts';
import { plodder } from '../../server/animals/designs/plodder.ts';
import { lengthenLegs, removeLegs, resize, stretch } from '../builder/shaping.ts';
import {
  DOWN,
  landings,
  onTheMove,
  type SeenBody,
  type SeenFoot,
  slides,
} from '../testing/on-the-move.ts';

/** The first creature with every piece of its back this long, and this hard. */
const backed = (length: number, hardness = 30) =>
  change(starter, (d) => {
    for (const segment of d.spine) Object.assign(segment, { length, hardness });
  });
const legged = (length: number) =>
  change(starter, (d) => {
    for (const leg of partsOf(d, 'leg')) leg.length = length;
  });
const longBacked = backed(210);

/** The first creature without its front legs, and with a tail this long. */
const onTwo = (tail: number) =>
  change(starter, (d) => {
    const [, front] = partsOf(d, 'leg');
    d.parts = d.parts.filter(({ id, on }) => id !== front?.id && on !== front?.id);
    for (const one of partsOf(d, 'tail')) one.length = tail;
  });

/** As a child does it in the builder: pulls every pair of legs longer by so many millimetres. */
const longerLegs = (design: Design, by: number) =>
  partsOf(design, 'leg').reduce((so, { id }) => lengthenLegs(so, id, by).design, design);
/** The same for the first creature with only its rear legs, which then gets a longer tail. */
const twoLegged = ({ legs, tail }: { legs: number; tail: number }) => {
  const [, front] = partsOf(starter, 'leg');
  const onTwo = longerLegs(removeLegs(starter, front?.id ?? 0), legs);
  return resize(onTwo, ['tail', 'length'], tail).design;
};
const shortTailed = change(strider, (d) => {
  for (const tail of partsOf(d, 'tail')) tail.length = 400;
});

const gallopers: [string, Design][] = [
  ['the first creature with legs a quarter longer', longerLegs(starter, 105)],
  ['the first creature with a back a little longer', stretch(starter, 100).design],
  ['the first creature with a long back', longBacked],
  ['the first creature with long legs', legged(800)],
  ['a grazer', grazer],
];
const trotters: [string, Design][] = [
  ['the first creature', starter],
  ['one with short legs', legged(330)],
  ['one with a long, stiff back', backed(210, 95)],
  ['a plodder', plodder],
];
const runners: [string, Design][] = [
  ['a long-necked one on two legs with a short tail', shortTailed],
  ['the first creature without its front legs', onTwo(300)],
];
const hoppers: [string, Design][] = [
  ['a long-necked one on two legs with a long tail', strider],
  ['one made with long legs and a long tail', twoLegged({ legs: 300, tail: 500 })],
  ['one made with the thinnest legs for their length', twoLegged({ legs: 800, tail: 500 })],
  ['one made with short legs and a long tail', twoLegged({ legs: -120, tail: 500 })],
  ['the first creature on two legs with a long tail', onTwo(900)],
  ['one with a tail as long as it gets', onTwo(2500)],
];
const all: [string, Design][] = [
  ...gallopers,
  ...trotters,
  ...runners,
  ...hoppers,
  ['six legs', trundler],
];

const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
const middle = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] as number;

/**
 * How much later each foot comes down than the left one at the rear, as a share of the time between two of its steps:
 * from 0, together, to 0.5, in turn.
 */
function apart(seen: SeenBody[]) {
  const down = landings(seen);
  const { feet } = seen[0] as SeenBody;
  const at = (end: SeenFoot['end'], side: SeenFoot['side']) =>
    down[feet.findIndex((foot) => foot.end === end && foot.side === side)];
  const between = (one: number[] | undefined, other: number[] | undefined) => {
    // On two legs there are no feet at the front.
    if (!one || !other) return Number.NaN;
    const cycle = middle(one.slice(1).map((frame, i) => frame - (one[i] as number)));
    const shares = one.map((frame) => Math.min(...other.map((o) => Math.abs(o - frame))) / cycle);
    // A film begins and ends in the middle of a step.
    return middle(shares);
  };
  return {
    rear: between(at('rear', 'left'), at('rear', 'right')),
    front: between(at('front', 'left'), at('front', 'right')),
    left: between(at('rear', 'left'), at('front', 'left')),
    across: between(at('rear', 'left'), at('front', 'right')),
  };
}

const flying = (seen: SeenBody[]) =>
  seen.filter(({ feet }) => feet.every(({ up }) => up >= DOWN)).length / seen.length;

/** How much the back between its first and its last piece in front of the neck bends up and down, in radians. */
function bending(seen: SeenBody[]) {
  return spread(
    seen.map(({ back }) => {
      const pitch = (i: number) => {
        const [a, b] = [back[i], back[i + 1]] as [SeenBody['head'], SeenBody['head']];
        return Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
      };
      return pitch(Math.floor(back.length / 2)) - pitch(0);
    }),
  );
}

const film = (design: Design, run: boolean) => {
  const { go } = onTheMove(design, { frame: 1 / 120 });
  go(2, 0, run);
  return go(2, 0, run);
};

describe.each(gallopers)('%s gallops', (_, design) => {
  const seen = film(design, true);

  test('its rear feet come down one just after the other, then its front feet', () => {
    const { rear, front, left } = apart(seen);
    for (const share of [rear, front]) {
      expect(share).toBeGreaterThan(0.04);
      expect(share).toBeLessThan(0.25);
    }
    expect(left).toBeGreaterThan(0.3);
  });

  test('there is a moment with no foot on the ground, and one with some', () => {
    expect(flying(seen)).toBeGreaterThan(0.1);
    expect(flying(seen)).toBeLessThan(0.75);
  });

  test('its back bends and stretches much more than at a walk', () => {
    expect(bending(seen)).toBeGreaterThan(0.25);
    expect(bending(seen)).toBeGreaterThan(bending(film(design, false)) * 2);
  });

  test('its head stays steadier than its shoulders and its rump', () => {
    const rises = (at: (one: SeenBody) => { y: number }) => spread(seen.map((one) => at(one).y));
    const rump = rises(({ back }) => back[0] as SeenBody['head']);
    expect(rump).toBeGreaterThan(0.04);
    expect(rises(({ head }) => head)).toBeLessThan(rump * 0.7);
  });
});

describe.each(trotters)('%s trots', (_, design) => {
  const seen = film(design, true);

  test('opposite legs come down together, and those of a pair in turn', () => {
    const { rear, front, across } = apart(seen);
    expect(rear).toBeGreaterThan(0.4);
    expect(front).toBeGreaterThan(0.4);
    expect(across).toBeLessThan(0.1);
  });

  test('it springs from step to step with a level back', () => {
    expect(flying(seen)).toBeGreaterThan(0.1);
    expect(bending(seen)).toBeLessThan(0.2);
  });
});

/** How much higher its back gets than when it stands, in metres. */
const leaps = (seen: SeenBody[], design: Design) => {
  const [standing] = onTheMove(design).go(1 / 60) as [SeenBody];
  const rump = ({ back }: SeenBody) => (back[1] as SeenBody['head']).y;
  return Math.max(...seen.map(rump)) - rump(standing);
};

describe.each(runners)('%s runs', (_, design) => {
  const seen = film(design, true);

  test('its feet come down in turn, with a short flight between them', () => {
    const { rear } = apart(seen);
    expect(rear).toBeGreaterThan(0.4);
    expect(flying(seen)).toBeGreaterThan(0.2);
  });
});

describe.each(hoppers)('%s hops', (_, design) => {
  const seen = film(design, true);

  test('both feet come down together', () => {
    expect(apart(seen).rear).toBeLessThan(0.05);
  });

  test('it leaps high, and its feet leave the ground with it', () => {
    expect(leaps(seen, design)).toBeGreaterThan(0.08);
    const highest = Math.max(...seen.map(({ feet }) => Math.min(...feet.map(({ up }) => up))));
    expect(highest).toBeGreaterThan(0.12);
  });

  test('it hops less often than it takes steps at a walk with one foot or the other', () => {
    const often = (all: SeenBody[]) => new Set(landings(all).flat()).size;
    expect(often(seen)).toBeLessThan(often(film(design, false)));
  });

  test('its head stays steadier than its back', () => {
    const height = (at: (one: SeenBody) => number) => spread(seen.map(at));
    expect(height(({ head }) => head.y)).toBeLessThan(
      height(({ back }) => (back[0] as SeenBody['head']).y),
    );
  });
});

test.each([...runners, ...hoppers])('at a walk, %s puts its feet down in turn', (_, design) => {
  expect(apart(film(design, false)).rear).toBeGreaterThan(0.4);
});

test.each([...gallopers, ...trotters])(
  'at a walk, %s puts down opposite legs together',
  (_, design) => {
    const { rear, front, across } = apart(film(design, false));
    expect(rear).toBeGreaterThan(0.2);
    expect(front).toBeGreaterThan(0.2);
    expect(across).toBeLessThan(0.15);
  },
);

/**
 * What a body is held to, in metres: how far a foot may slide in a frame, and how near to the ground its back may come.
 * One that hangs a centimetre above the ground when it stands presses its belly a centimetre into the grass with a deep
 * breath. If it stands on two legs, they are folded as far as they go, so its feet have to give way a little. Both were so
 * when it could only walk faster.
 */
const limitsOf = ({ clear, feet }: SeenBody) => {
  const isLow = clear < 0.05;
  return { slide: isLow && feet.length === 2 ? 0.01 : 0.005, near: isLow ? -0.012 : 0.02 };
};

describe.each(all)('%s, going from one rhythm to another', (_, design) => {
  /** What a child does with the run key, and the way the ground lies. */
  const outings: [string, (go: ReturnType<typeof onTheMove>['go']) => SeenBody[]][] = [
    ['from standing to a run, and to a stop', (go) => [...go(0.5), ...go(1.5, 0, true), ...go(1)]],
    ['from a walk to a run, and back', (go) => [...go(1, 0), ...go(1.5, 0, true), ...go(1.5, 0)]],
    [
      'tapping the run key',
      (go) => [0.1, 0.2, 0.3, 0.15, 0.25].flatMap((s) => [...go(s, 0, true), ...go(s, 0)]),
    ],
    [
      'running in curves, and right round',
      (go) => [
        ...go(1, 0, true),
        ...go(0.6, 0.8, true),
        ...go(0.6, -0.3, true),
        ...go(1, 2.8, true),
      ],
    ],
  ];
  const grounds: [string, (x: number, z: number) => { height: number }][] = [
    ['level ground', () => ({ height: 0 })],
    ['a slope up', (_x, z) => ({ height: 0.3 * z })],
    ['a slope down', (_x, z) => ({ height: -0.3 * z })],
  ];

  describe.each(outings)('%s', (_, outing) => {
    test.each(grounds)('no foot slides over %s, jumps, or sinks into it', (_, groundAt) => {
      const { go, pace } = onTheMove(design, { groundAt });
      const limits = limitsOf(go(1 / 60)[0] as SeenBody);
      const seen = outing(go);
      expect(Math.max(...slides(seen))).toBeLessThan(limits.slide);
      expect(Math.min(...seen.flatMap(({ feet }) => feet.map(({ up }) => up)))).toBeGreaterThan(
        -0.01,
      );
      const speeds = seen.slice(1).flatMap(({ feet }, i) =>
        feet.map(({ x, z }, n) => {
          const before = seen[i]?.feet[n] as SeenFoot;
          return Math.hypot(x - before.x, z - before.z) * 60;
        }),
      );
      expect(Math.max(...speeds)).toBeLessThan(pace.runMetresPerSecond * 3.5);
    });

    test('its back moves on without a jerk, and stays off the ground', () => {
      const { go } = onTheMove(design);
      const limits = limitsOf(go(1 / 60)[0] as SeenBody);
      // Longer legs lift it higher.
      const legs = Math.max(...partsOf(design, 'leg').map(({ length }) => length)) / 1000;
      const seen = outing(go);
      const heights = seen.map(({ back }) => back.map(({ y }) => y));
      const jumps = heights
        .slice(1)
        .flatMap((now, i) => now.map((y, n) => Math.abs(y - (heights[i]?.[n] as number))));
      expect(Math.max(...jumps)).toBeLessThan(0.05 + 0.03 * legs);
      expect(Math.min(...seen.map(({ clear }) => clear))).toBeGreaterThan(limits.near);
    });
  });

  test('no leg steps twice in a hurry while the rhythm changes', () => {
    const { go } = onTheMove(design, { frame: 1 / 120 });
    go(1, 0);
    const steady = (seen: SeenBody[]) => {
      const gaps = landings(seen).flatMap((at) => at.slice(1).map((f, i) => f - (at[i] as number)));
      return { least: Math.min(...gaps), most: Math.max(...gaps) };
    };
    const change = steady([...go(1.2, 0, true), ...go(1.2, 0)]);
    const run = steady(film(design, true));
    const walk = steady(film(design, false));
    expect(change.least).toBeGreaterThan(Math.min(run.least, walk.least) * 0.6);
    expect(change.most).toBeLessThan(Math.max(run.most, walk.most) * 1.7);
  });

  test('it moves the same at 30, 60 and 120 frames a second', () => {
    const after = (frame: number) => {
      const { go } = onTheMove(design, { frame });
      go(1, 0);
      return go(0.7, 0, true).at(-1) as SeenBody;
    };
    const usual = after(1 / 60);
    for (const one of [after(1 / 30), after(1 / 120)])
      [...one.back, ...one.tail].forEach((joint, i) => {
        expect(
          joint.distanceTo([...usual.back, ...usual.tail][i] as SeenBody['head']),
        ).toBeLessThan(0.08);
      });
  });
});

test('a body without legs winds on at a run as it does at a walk, on the ground', () => {
  const seen = [...onTheMove(ribbon).go(1, 0), ...onTheMove(ribbon).go(2, 0, true)];
  expect(Math.max(...seen.map(({ clear }) => clear))).toBeLessThan(0.05);
});
