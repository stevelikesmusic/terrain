import type { Design, Part, Segment } from '@terrain/shared/design/format.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { change, partsOf } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { randomDesign } from '@terrain/shared/testing/random-designs.ts';
import { randomRuns } from '@terrain/shared/testing/random-runs.ts';
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { bodyShape, type Detail, type Shape } from './body-shape.ts';
import { quickStanding } from './standing.ts';
import { Surface } from './surface.ts';

const shapeOf = (design: Design) => bodyShape(design, quickStanding(design).volumes, 'low');
const axis = ({ positions }: Shape, at: 0 | 1 | 2) => positions.filter((_, i) => i % 3 === at);
const reach = (values: Float32Array) => [Math.min(...values), Math.max(...values)] as const;

/** The space inside a closed surface. It is negative when the surface is inside out. */
function space({ positions, index }: Shape) {
  let sum = 0;
  const point = (corner: number) => positions.subarray(corner * 3, corner * 3 + 3);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((n) => point(index[i + n] as number)) as [
      Float32Array,
      Float32Array,
      Float32Array,
    ];
    const [ax = 0, ay = 0, az = 0] = a;
    const [bx = 0, by = 0, bz = 0] = b;
    const [cx = 0, cy = 0, cz = 0] = c;
    sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return sum / 6;
}

describe('the drawing of a body', () => {
  test('is as wide as its player made it', () => {
    const wide = change(ribbon, (d) => {
      for (const segment of d.spine) segment.width = 500;
    });
    const [left, right] = reach(axis(shapeOf(wide), 0));
    expect(right - left).toBeGreaterThan(0.48);
    expect(right - left).toBeLessThan(0.53);
  });

  describe('its head', () => {
    const headed = (head: object) =>
      change(starter, (d) => {
        for (const part of partsOf(d, 'head')) Object.assign(part, head);
      });
    /** The skin in front of the neck, without the eyes. */
    const skull = (head: object) => {
      const design = headed(head);
      const { volumes } = quickStanding(design);
      const neck = volumes.find(({ of }) => of === 'head') as Volume;
      const eyeless = { ...design, parts: design.parts.filter(({ type }) => type !== 'eye') };
      const { positions } = bodyShape(eyeless, volumes, 'low');
      const points = Array.from({ length: positions.length / 3 }, (_, i) => ({
        x: Math.abs(positions[i * 3] as number),
        ahead: (positions[i * 3 + 2] as number) - neck.from.z,
      })).filter(({ ahead }) => ahead > 0);
      const long = Math.max(...points.map(({ ahead }) => ahead));
      /** How wide it is between these two shares of its length. */
      const wide = (from: number, to: number) =>
        2 *
        Math.max(
          ...points
            .filter(({ ahead }) => ahead >= from * long && ahead <= to * long)
            .map(({ x }) => x),
        );
      return { long, wide };
    };

    test.each([
      [360, 360],
      [360, 500],
      [200, 500],
      [600, 200],
    ])('is as long and as wide as its player made it: %d by %d mm', (length, width) => {
      for (const style of ['round', 'long']) {
        const { long, wide } = skull({ length, width, style });
        expect(Math.abs(long * 1000 - length)).toBeLessThan(length * 0.2);
        expect(Math.abs(wide(0, 1) * 1000 - width)).toBeLessThan(width * 0.08);
      }
    });

    test('narrows to a snout when its style is long, and stays round otherwise', () => {
      const narrows = (style: string) => {
        const { wide } = skull({ style });
        return wide(0.7, 0.85) / wide(0, 1);
      };
      expect(narrows('long')).toBeLessThan(narrows('round') * 0.8);
    });

    test('has its smile at the end of its snout', () => {
      const design = headed({ style: 'long', length: 600, width: 260 });
      const { volumes } = quickStanding(design);
      const neck = volumes.find(({ of }) => of === 'head') as Volume;
      const { positions, colors } = bodyShape(design, volumes, 'low');
      const ahead: number[] = [];
      // Darker than the skin, and not as black as the pupils.
      for (let i = 0; i < colors.length; i += 3) {
        const red = colors[i] as number;
        if (red > 0.1 && red < 0.3) ahead.push((positions[i + 2] as number) - neck.from.z);
      }
      expect(ahead.length).toBeGreaterThan(0);
      expect(Math.max(...ahead)).toBeGreaterThan(0.545);
    });

    test('never gets smaller than its eyes', () => {
      const design = headed({ length: 80, width: 60 });
      const { volumes } = quickStanding(design);
      const neck = volumes.find(({ of }) => of === 'head') as Volume;
      const { positions, colors } = bodyShape(design, volumes, 'low');
      const eyes = Array.from({ length: positions.length / 3 }, (_, i) => i * 3)
        .filter((i) => Math.min(...colors.subarray(i, i + 3)) > 0.9)
        .map((i) => [...positions.subarray(i, i + 3)] as [number, number, number]);
      expect(eyes.length).toBeGreaterThan(0);
      // On its left and on its right, none of them reaches over the middle.
      const right = eyes.slice(0, eyes.length / 2).map(([x]) => x);
      expect(Math.max(...right)).toBeLessThan(0.005);
      for (const [, y] of eyes) expect(y - neck.from.y).toBeGreaterThan(-0.03);
    });
  });

  test('lights up the part that is pulled, and only that', () => {
    const { volumes } = quickStanding(starter);
    const plain = bodyShape(starter, volumes, 'low');
    const [rump, neck] = [
      volumes.find(({ of }) => of === 'trunk'),
      volumes.find(({ of }) => of === 'head'),
    ];
    const lit = (part: 'head' | 'tail' | 'body') => {
      const { colors, positions } = bodyShape(starter, volumes, 'low', undefined, part);
      const places: number[] = [];
      for (let i = 0; i < colors.length; i += 3)
        if (colors[i + 2] !== plain.colors[i + 2]) places.push(positions[i + 2] as number);
      return [Math.min(...places), Math.max(...places)] as const;
    };
    expect(lit('tail')[0]).toBeLessThan(-0.25);
    expect(lit('tail')[1]).toBeLessThan((rump?.from.z ?? 0) + 0.05);
    // The rings of the neck are tilted, so these two overlap a little.
    expect(lit('head')[0]).toBeGreaterThan((neck?.from.z ?? 0) - 0.1);
    expect(lit('body')[0]).toBeGreaterThan(-0.05);
    expect(lit('body')[1]).toBeLessThan((neck?.from.z ?? 0) + 0.1);
  });

  test.each([
    ['two legs', strider],
    ['six legs', trundler],
    ['no legs', ribbon],
  ])('with %s touches the ground and does not sink into it', (_, design) => {
    const [lowest] = reach(axis(shapeOf(design), 1));
    expect(lowest).toBeGreaterThan(-0.02);
    expect(lowest).toBeLessThan(0.02);
  });

  test('is the same on both sides', () => {
    const [left, right] = reach(axis(shapeOf(trundler), 0));
    expect(left).toBeCloseTo(-right, 5);
  });

  test('is not too much for a phone, even with as much of everything as there can be', () => {
    const eyes = partsOf(trundler, 'eye').slice(0, 1);
    const [leg] = partsOf(trundler, 'leg');
    const full = change(ribbon, (d) => {
      d.spine = Array.from({ length: 12 }, () => ({ ...(d.spine[0] as Segment), length: 330 }));
      d.parts = [
        ...d.parts.filter(({ type }) => type !== 'eye'),
        ...[21, 22, 23].flatMap((id) => eyes.map((eye) => ({ ...eye, id, on: 1 }))),
        ...[31, 32, 33, 34].map((id, i) => ({ ...(leg as Part), id, along: 10 + i * 25 })),
      ];
    });
    expect(loadDesign(saveDesign(full)).ok).toBe(true);
    expect(shapeOf(full).index.length / 3).toBeLessThanOrEqual(12_000);
  });

  test.each(Array.from({ length: 11 }, (_, i) => i + 2))(
    'is not too much for a phone with %i pieces in its back, a snout and as many parts as there can be',
    (pieces) => {
      const [eye] = partsOf(trundler, 'eye');
      const [leg] = partsOf(trundler, 'leg');
      const full = change(ribbon, (d) => {
        const segment = { ...(d.spine[0] as Segment), length: 330 };
        d.spine = Array.from({ length: pieces }, () => segment);
        for (const head of partsOf(d, 'head'))
          Object.assign(head, { style: 'long', length: 600, width: 200 });
        d.parts = [
          ...d.parts.filter(({ type }) => type !== 'eye'),
          ...[21, 22, 23].map((id) => ({ ...(eye as Part), id, on: 1 })),
          ...[31, 32, 33, 34].map((id, i) => ({ ...(leg as Part), id, along: 5 + i * 30 })),
        ] as Part[];
      });
      expect(loadDesign(saveDesign(full)).ok).toBe(true);
      expect(shapeOf(full).index.length / 3).toBeLessThanOrEqual(12_000);
    },
  );

  test('looks the same on a surface that other bodies were drawn on before', () => {
    const used = new Surface();
    const draw = (design: Design, detail: Detail, surface?: Surface) => {
      const { volumes } = quickStanding(design);
      const { positions, normals, colors, index } = bodyShape(
        design,
        volumes,
        detail,
        undefined,
        undefined,
        surface,
      );
      return [positions, normals, colors, index].map((values) => [...values]);
    };
    for (const design of [starter, ribbon, strider, strider])
      for (const detail of ['high', 'far'] as const)
        expect(draw(design, detail, used)).toEqual(draw(design, detail));
  });

  test('keeps its triangles when it moves on the same surface, and gets others when it changes', () => {
    const surface = new Surface();
    const trianglesOf = (design: Design, detail: Detail, moved = 0) => {
      const volumes = quickStanding(design).volumes.map((one) => ({
        ...one,
        to: { ...one.to, x: one.to.x + moved },
      }));
      return bodyShape(design, volumes, detail, undefined, undefined, surface).index;
    };
    const first = trianglesOf(strider, 'low');
    expect(trianglesOf(strider, 'low', 0.02)).toBe(first);
    expect(trianglesOf(strider, 'far')).not.toBe(first);
    expect(trianglesOf(ribbon, 'low')).not.toEqual(first);
  });

  test('has no gaps, faces outward, and is never too much for a phone, whatever the body', async () => {
    const isSound = (design: Design) => {
      const shape = shapeOf(design);
      expect(shape.positions.every(Number.isFinite)).toBe(true);
      expect(shape.normals.every(Number.isFinite)).toBe(true);
      expect(space(shape)).toBeGreaterThan(0);
      expect(openEdges(shape)).toBe(0);
      expect(shape.index.length / 3).toBeLessThanOrEqual(12_000);
    };
    await fc.assert(fc.property(randomDesign, isSound), randomRuns(50));
  });
});

describe('a body that bends to the side', () => {
  /** Curved like a hook, as in a sharp turn, and with its head turned that way. */
  const bent = (design: Design, angle: number) => {
    const turned = ({ x, y, z }: Point): Point => {
      const turn = angle * z;
      return { x: x + (z * Math.sin(turn)) / 2, y, z: z * Math.cos(turn / 2) };
    };
    return quickStanding(design).volumes.map((one) => ({
      ...one,
      from: turned(one.from),
      to: turned(one.to),
    }));
  };

  test('has no gaps, faces outward, and goes where its pieces go', async () => {
    const isSound = (design: Design) => {
      const volumes = bent(design, 0.6);
      const shape = bodyShape(design, volumes, 'low');
      expect(shape.positions.every(Number.isFinite)).toBe(true);
      expect(space(shape)).toBeGreaterThan(0);
      expect(openEdges(shape)).toBe(0);
    };
    for (const design of [strider, trundler, ribbon]) isSound(design);
    await fc.assert(fc.property(randomDesign, isSound), randomRuns(50));
    const volumes = bent(ribbon, 0.6);
    const { positions } = bodyShape(ribbon, volumes, 'low');
    for (const { from, fromRadius } of volumes.filter(({ of }) => of === 'trunk')) {
      const near = Array.from({ length: positions.length / 3 }, (_, i) => {
        const [x = 0, y = 0, z = 0] = positions.subarray(i * 3, i * 3 + 3);
        return Math.hypot(x - from.x, y - from.y, z - from.z);
      });
      expect(Math.min(...near)).toBeLessThan(fromRadius * 1.15);
    }
  });

  test('has its eyes and mouth on the front of its head, wherever that points', () => {
    const { volumes } = quickStanding(starter);
    const head = volumes.find(({ of }) => of === 'head') as Volume;
    const long = head.to.z - head.from.z;
    const turned = volumes.map((one) =>
      one === head ? { ...one, to: { ...one.from, x: one.from.x + long } } : one,
    );
    /** The middle of everything as white as an eye. */
    const eyes = (pieces: Volume[]) => {
      const { positions, colors } = bodyShape(starter, pieces, 'low');
      const white: number[][] = [];
      for (let i = 0; i < positions.length; i += 3)
        if (Math.min(...colors.subarray(i, i + 3)) > 0.9)
          white.push([...positions.subarray(i, i + 3)]);
      return [0, 1, 2].map(
        (axis) => white.reduce((sum, at) => sum + (at[axis] ?? 0), 0) / white.length,
      ) as [number, number, number];
    };
    const [x, y, z] = eyes(volumes);
    const [sideX, sideY, sideZ] = eyes(turned);
    // What was ahead of the neck is now as far to its left.
    expect(sideX - head.from.x).toBeCloseTo(z - head.from.z, 3);
    expect(sideZ - head.from.z).toBeCloseTo(x - head.from.x, 3);
    expect(sideY).toBeCloseTo(y, 3);
  });
});

/** Edges with a triangle on only one side of them, by place, since corners in one place may be drawn separately. */
function openEdges({ positions, index }: Shape) {
  const names = new Map<string, number>();
  const placeOf = (corner: number) => {
    const name = [0, 1, 2].map((n) => (positions[corner * 3 + n] as number).toFixed(6)).join();
    if (!names.has(name)) names.set(name, names.size);
    return names.get(name) as number;
  };
  const edges = new Map<string, number>();
  for (let i = 0; i < index.length; i += 3)
    for (let n = 0; n < 3; n++) {
      const from = placeOf(index[i + n] as number);
      const to = placeOf(index[i + ((n + 1) % 3)] as number);
      if (from === to) continue;
      const [name, way] = from < to ? [`${from} ${to}`, 1] : [`${to} ${from}`, -1];
      edges.set(name, (edges.get(name) ?? 0) + way);
    }
  return [...edges.values()].filter((sum) => sum !== 0).length;
}
