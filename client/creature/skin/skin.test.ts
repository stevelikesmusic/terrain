import type { Design } from '@terrain/shared/design/format.ts';
import { PATTERNS } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { change } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { type AgeName, asItIsAt } from '../../builder/ages.ts';
import { fatten, stretch } from '../../builder/shaping.ts';
import { different, eightLegs } from '../../testing/moving/different.ts';
import { bodyShape, type Shape } from '../body-shape.ts';
import { BodyView } from '../body-view.ts';
import type { Detail } from '../fineness.ts';
import { nearest } from '../near-body.ts';
import { quickStanding } from '../standing.ts';
import { Stroll } from '../strolling.ts';
import { dressOf } from './dress.ts';

const spotted = change(starter, (d) => {
  Object.assign(d.color, { accent: '#2aa198', pattern: 'spots' });
});
const bodies: [string, Design][] = [
  ['the first creature', spotted],
  ['a long one without legs', ribbon],
  ['one on two legs', strider],
  ['one on eight legs', eightLegs],
];
const level = () => ({ height: 0 });
const ON_SKIN = ['color', 'accent', 'chart', 'marks', 'place', 'facing'];
const skinOf = ({ object: { geometry } }: BodyView) =>
  ON_SKIN.map((name) => [...geometry.getAttribute(name).array]);
const versionsOf = ({ object: { geometry } }: BodyView) =>
  ON_SKIN.map((name) => (geometry.getAttribute(name) as { version?: number }).version);

describe('what is on the skin', () => {
  test.each(bodies)('stays in its place while %s stands, walks, turns and runs', (_, design) => {
    const stroll = new Stroll(quickStanding(design));
    const view = new BodyView('low');
    let place = { x: 0, z: 0, heading: 0 };
    const go = (seconds: number, speed: number, turn: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        const heading = place.heading + turn / 30;
        const [x, z] = [place.x + Math.sin(heading) * speed, place.z + Math.cos(heading) * speed];
        place = { x, z, heading };
        stroll.go(1 / 30, place, level);
        view.draw(design, stroll.volumes);
      }
    };
    go(0.1, 0, 0);
    const [before, sent] = [skinOf(view), versionsOf(view)];
    const shape = [...view.object.geometry.getAttribute('position').array];
    go(1, 0.03, 0);
    go(1, 0.03, 1.5);
    go(1, 0.1, 0);
    expect([...view.object.geometry.getAttribute('position').array]).not.toEqual(shape);
    expect(skinOf(view)).toEqual(before);
    // Nor is any of it sent to the graphics card again.
    expect(versionsOf(view)).toEqual(sent);
  });

  test('changes with the colors that its player chooses', () => {
    const view = new BodyView('low');
    const { volumes } = quickStanding(starter);
    view.draw(starter, volumes);
    const before = skinOf(view);
    view.draw(spotted, volumes);
    expect(skinOf(view)).not.toEqual(before);
  });

  /** Where each corner is on the skin, for those with a pattern. */
  const charts = (design: Design, detail: Detail = 'low') => {
    const { chart, marks } = dressOf(design, quickStanding(design).volumes, detail);
    return { chart, marks };
  };
  const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b), 0);

  test.each(bodies)('is the same on %s from a baby to an elder', (_, design) => {
    const at = (age: AgeName) => {
      const { body, volumes } = asItIsAt(design, age);
      return dressOf(body, volumes, 'low');
    };
    const grown = at('grown');
    for (const age of ['baby', 'young', 'old'] as const) {
      const { chart, place, marks } = at(age);
      expect(chart, age).toEqual(grown.chart);
      expect(place, age).toEqual(grown.place);
      // The scales of a baby stand out less than those of an adult, or it would be as rough as bark.
      const stands = (all: Float32Array) => Math.max(...all.filter((_, i) => i % 4 === 2));
      if (age === 'baby') expect(stands(marks)).toBeLessThan(stands(grown.marks));
    }
  });

  test('moves only a little with each small pull in the creature builder', () => {
    const start = charts(spotted);
    for (const { design } of [stretch(spotted, 20), fatten(spotted, 0.5, 20)]) {
      const { chart } = charts(design);
      const moved = [...chart].map((value, i) => Math.abs(value - (start.chart[i] as number)));
      expect(most(moved)).toBeLessThan(0.15);
    }
  });

  test.each(bodies)('looks the same on %s from close by and far away', (_, design) => {
    const { volumes } = quickStanding(design);
    const drawn = (detail: Detail) => {
      const { positions, skin } = bodyShape(design, volumes, detail);
      return corners(positions).map((at, i) => ({
        at,
        chart: skin.charts.subarray(i * 4, i * 4 + 4),
        marks: skin.marks.subarray(i * 3, i * 3 + 3),
      }));
    };
    const fine = drawn('high');
    const apart: number[] = [];
    for (const { at, chart, marks } of drawn('far')) {
      // Only the middle of the body: around thin legs and at both ends, the far one is a little smaller.
      if ((marks[0] ?? 0) < 0.9 || marks[1] !== 0) continue;
      const near = fine
        .filter(({ marks }) => marks[1] === 0 && (marks[0] ?? 0) > 0)
        .map((one) => ({ one, far: distance(one.at, at) }))
        .reduce((a, b) => (b.far < a.far ? b : a));
      apart.push(
        Math.hypot(
          (near.one.chart[0] ?? 0) - (chart[0] ?? 0),
          (near.one.chart[1] ?? 0) - (chart[1] ?? 0),
        ),
      );
    }
    expect(apart.length).toBeGreaterThan(20);
    expect(most(apart)).toBeLessThan(0.3);
  });
});

const corners = (values: Float32Array) =>
  Array.from({ length: values.length / 3 }, (_, i) => values.subarray(i * 3, i * 3 + 3));
const distance = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.hypot(...[0, 1, 2].map((n) => (a[n] as number) - (b[n] as number)));

describe('no seam shows', () => {
  /**
   * The most that a triangle squeezes what is on the skin: along it, for the size of that triangle and the thickness of
   * the body, and round it. A seam would squeeze a whole pattern into one triangle.
   */
  function squeezed({ positions, skin, index }: Shape, volumes: Volume[]) {
    const widest = Math.max(...volumes.map(({ fromRadius }) => fromRadius));
    const trunk = volumes.filter(({ limb }) => !limb);
    // The top of a leg is inside the body, where nobody sees it.
    const isHidden = ([x = 0, y = 0, z = 0]: Float32Array) =>
      nearest({ x, y, z }, trunk).away < -0.03;
    let [along, round] = [0, 0];
    const at = corners(positions);
    for (let i = 0; i < index.length; i++) {
      const [a, b] = [index[i] as number, index[i % 3 === 2 ? i - 2 : i + 1] as number];
      if (!skin.marks[a * 3] || !skin.marks[b * 3]) continue;
      if ([a, b].some((n) => isHidden(at[n] as Float32Array))) continue;
      const long = distance(at[a] as Float32Array, at[b] as Float32Array) / widest;
      const step = (n: number) =>
        Math.abs((skin.charts[a * 4 + n] ?? 0) - (skin.charts[b * 4 + n] ?? 0));
      // What is all leg has nothing of the body's pattern.
      const isLeg = skin.marks[a * 3 + 1] === 1 && skin.marks[b * 3 + 1] === 1;
      round = Math.max(round, isLeg ? 0 : step(1), step(3));
      if (!isLeg) along = Math.max(along, step(0) - 3 * long);
    }
    return { along, round };
  }

  test('anywhere around or along the most different bodies that the creature builder makes', () => {
    for (const design of different) {
      const { volumes } = quickStanding(design);
      const { along, round } = squeezed(bodyShape(design, volumes, 'low'), volumes);
      expect(along).toBeLessThan(0.1);
      // At a seam it would go nearly all the way round.
      expect(round).toBeLessThan(0.4);
    }
  });

  test('and every corner of any body has a place on its skin', async () => {
    const isWhole = (design: Design) => {
      const worn = dressOf(design, quickStanding(design).volumes, 'far');
      for (const values of Object.values(worn)) expect(values.every(Number.isFinite)).toBe(true);
    };
    await fc.assert(fc.property(randomDesign, isWhole), randomRuns(50));
  });

  test('where a leg leaves the body: it has the color and the pattern that the body has there', () => {
    for (const design of [starter, strider, trundler, eightLegs]) {
      const { volumes } = quickStanding(design);
      const { positions, colors, skin } = bodyShape(design, volumes, 'high');
      const bare = {
        ...design,
        parts: design.parts.filter(({ type }) => !['leg', 'foot'].includes(type)),
      };
      const body = bodyShape(
        bare,
        volumes.filter(({ limb }) => !limb),
        'high',
      );
      const [all, trunk] = [corners(positions), corners(body.positions)];
      const onBody = trunk.flatMap((at, n) => (body.skin.marks[n * 3 + 2] ? [{ at, n }] : []));
      const apart = (a: Float32Array, b: Float32Array, i: number, n: number) =>
        Math.abs((a[i] ?? 0) - (b[n] ?? 0));
      let met = 0;
      for (const [i, at] of all.entries()) {
        // The legs come after the back, and only the skin of a leg turns into that of the body.
        const leg = skin.marks[i * 3 + 1] ?? 0;
        if (leg === 0 || leg > 0.3) continue;
        let near = { n: 0, far: Number.POSITIVE_INFINITY };
        for (const one of onBody) {
          const far = distance(at, one.at);
          if (far < near.far) near = { n: one.n, far };
        }
        if (near.far > 0.03) continue;
        met++;
        for (const c of [0, 1, 2])
          expect(apart(colors, body.colors, i * 3 + c, near.n * 3 + c)).toBeLessThan(0.2);
        for (const c of [0, 1])
          expect(apart(skin.charts, body.skin.charts, i * 4 + c, near.n * 4 + c)).toBeLessThan(0.3);
      }
      expect(met).toBeGreaterThan(8);
    }
  });

  test('no spot is cut in two where a leg covers half of it', () => {
    for (const design of [spotted, strider, eightLegs]) {
      const { volumes } = quickStanding(design);
      const { positions, skin } = bodyShape(design, volumes, 'high');
      const hips = volumes.filter(({ of }) => of === 'thigh');
      const free = corners(positions).filter((at, i) =>
        hips.some(
          ({ from, fromRadius }) =>
            skin.marks[i * 3 + 2] && distance(at, [from.x, from.y, from.z]) < fromRadius * 1.1,
        ),
      );
      const shown = corners(positions).filter(
        (at, i) => free.includes(at) && (skin.marks[i * 3] ?? 0) > 0.1,
      );
      expect(free.length).toBeGreaterThan(4);
      expect(shown).toEqual([]);
    }
  });

  test('on a leg that is folded up past level: its front stays its front', () => {
    const { volumes } = quickStanding(starter);
    const thigh = volumes.find(
      ({ of, limb }) => of === 'thigh' && limb?.endsWith('left'),
    ) as Volume;
    const { from, limb } = thigh;
    /** How far ahead of its hip the front of the thigh is, when its knee is this much higher than its hip. */
    const front = (rise: number) => {
      const knee = { x: from.x + 0.2, y: from.y + rise, z: from.z };
      const ankle = { ...knee, y: knee.y - 0.2 };
      const ends = { thigh: [from, knee], shin: [knee, ankle], foot: [ankle, ankle] } as const;
      const leg = volumes.flatMap((one) => {
        if (one.limb !== limb) return [];
        const [start, end] = ends[one.of as keyof typeof ends];
        return [{ ...one, from: start, to: end }];
      });
      const trunk = volumes.filter((one) => !one.limb);
      const { positions, skin } = bodyShape(starter, [...trunk, ...leg], 'low');
      const ahead = corners(positions).flatMap((at, i) => {
        const far = distance(at, [from.x, from.y, from.z]);
        const isFront = skin.marks[i * 3 + 1] && (skin.charts[i * 4 + 3] ?? 1) < 0.01;
        return isFront && far > 0.05 && far < 0.15 ? [(at[2] as number) - from.z] : [];
      });
      return Math.min(...ahead);
    };
    expect(front(-0.05)).toBeGreaterThan(0.03);
    expect(front(0.05)).toBeGreaterThan(0.03);
  });
});

describe('a creature that was saved before there were skins', () => {
  test('gets no pattern that its player did not choose, and keeps its colors', () => {
    const { volumes } = quickStanding(starter);
    const plain = change(starter, (d) => {
      Object.assign(d.color, {
        base: '#3f7fd6',
        belly: '#bcd2f1',
        accent: '#3f7fd6',
        pattern: 'plain',
      });
    });
    const { accent, color, marks } = dressOf(plain, volumes, 'low');
    expect(new Set(accent.filter((_, i) => i % 4 === 3))).toEqual(new Set([0]));
    // Its flanks are the color that was chosen, whose blue is by far the strongest.
    const flanks = corners(color).filter((_, i) => marks[i * 4 + 2]);
    expect(
      flanks.some(([r = 0, g = 0, b = 0]) => distance([r, g, b], [0.05, 0.212, 0.672]) < 0.02),
    ).toBe(true);
  });

  test('has a pattern as soon as one is chosen, and each is another', () => {
    const { volumes } = quickStanding(starter);
    const kinds = PATTERNS.map((pattern) => {
      const chosen = change(starter, (d) => Object.assign(d.color, { pattern }));
      return dressOf(chosen, volumes, 'low').accent[3];
    });
    expect(new Set(kinds).size).toBe(PATTERNS.length);
  });
});

test('larger patterns are larger, at every size that the format offers', () => {
  const { volumes } = quickStanding(spotted);
  const repeats = [0, 20, 40, 60, 80, 100].map((patternSize) => {
    const { chart } = dressOf(
      change(spotted, (d) => Object.assign(d.color, { patternSize })),
      volumes,
      'low',
    );
    return Math.max(...chart.filter((_, i) => i % 4 === 1));
  });
  expect(repeats).toEqual(repeats.toSorted((a, b) => b - a));
  expect(new Set(repeats).size).toBe(repeats.length);
});

test('scales are larger than the fine grain of skin', () => {
  const coarse = (type: 'skin' | 'scales') => {
    const design = change(starter, (d) => Object.assign(d.covering, { type }));
    return Math.max(
      ...dressOf(design, quickStanding(design).volumes, 'low').marks.filter((_, i) => i % 4 === 3),
    );
  };
  expect(coarse('scales')).toBeGreaterThan(coarse('skin'));
});
