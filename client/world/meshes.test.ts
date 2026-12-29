import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, test } from 'vitest';
import { groundMesh, type Mesh, surroundMesh, waterMesh } from './meshes.ts';

const valley = theValley();
/** Ten squares each way, across the river. */
const patch = { column: 135, row: 100, squares: 10 };
/** Half in the water and half on the bank. */
const bank = { column: 80, row: 100, squares: 10 };
/** The same, high and dry on the ridge. */
const dry = { column: 10, row: 120, squares: 10 };

type Corner = [number, number, number];
const triangles = ({ positions, index }: Mesh) =>
  Array.from({ length: index.length / 3 }, (_, i) =>
    [0, 1, 2].map((n) => {
      const at = 3 * (index[3 * i + n] as number);
      return [...positions.slice(at, at + 3)] as Corner;
    }),
  ) as [Corner, Corner, Corner][];
const middle = (corners: Corner[]) =>
  [0, 1, 2].map((axis) => corners.reduce((sum, c) => sum + (c[axis] as number), 0) / 3) as Corner;
/** How far above its first two edges a triangle faces: above zero, it is seen from above. */
const facesUp = ([a, b, c]: [Corner, Corner, Corner]) =>
  (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);

describe('the ground that is drawn', () => {
  const ground = groundMesh(valley, patch);

  test('is two triangles for every square of its patch, all seen from above', () => {
    expect(triangles(ground)).toHaveLength(200);
    for (const triangle of triangles(ground)) expect(facesUp(triangle)).toBeGreaterThan(0);
  });

  test('is the ground that creatures stand on, also between the corners', () => {
    for (const triangle of triangles(ground)) {
      const [x, y, z] = middle(triangle);
      expect(y).toBeCloseTo(valley.groundAt(x, z).height, 4);
    }
  });

  test('covers its patch and no more', () => {
    const xs = ground.positions.filter((_, i) => i % 3 === 0);
    const zs = ground.positions.filter((_, i) => i % 3 === 2);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([20, 40]);
    expect([Math.min(...zs), Math.max(...zs)]).toEqual([-50, -30]);
  });

  test('has an upward normal of length 1 and a color at every corner', () => {
    expect(ground.normals).toHaveLength(ground.positions.length);
    expect(ground.colors).toHaveLength(ground.positions.length);
    for (let i = 0; i < ground.normals.length; i += 3) {
      const [x = 0, y = 0, z = 0] = ground.normals.slice(i, i + 3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
      expect(y).toBeGreaterThan(0);
    }
  });
});

describe('the slopes of the ground that is drawn', () => {
  test('are lit from the side they face: each normal leans downhill', () => {
    const { positions, normals } = groundMesh(valley, dry);
    const height = (x: number, z: number) => valley.groundAt(x, z).height;
    let steep = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const [x = 0, , z = 0] = positions.slice(i, i + 3);
      const rises = [
        height(x + 2, z) - height(x - 2, z),
        height(x, z + 2) - height(x, z - 2),
      ] as const;
      for (const [rise, lean] of [
        [rises[0], normals[i] as number],
        [rises[1], normals[i + 2] as number],
      ] as const) {
        if (Math.abs(rise) < 0.2) continue;
        steep++;
        expect(Math.sign(lean)).toBe(-Math.sign(rise));
      }
    }
    expect(steep).toBeGreaterThan(20);
  });
});

describe('the water that is drawn', () => {
  test('is at the surface wherever it is deep enough to see', () => {
    const corners = triangles(waterMesh(valley, patch)).flat();
    expect(corners.length).toBeGreaterThan(0);
    for (const [x, y, z] of corners) {
      const water = valley.waterAt(x, z);
      if (water) expect(y).toBeCloseTo(water.level, 4);
    }
  });

  test('runs level into the bank: a dry corner is as high as the water beside it', () => {
    let dryCorners = 0;
    for (const [x, y, z] of triangles(waterMesh(valley, bank)).flat()) {
      if (valley.waterAt(x, z)) continue;
      const beside = [-2, 0, 2]
        .flatMap((u) => [-2, 0, 2].map((w) => valley.waterAt(x + u, z + w)?.level))
        .filter((level) => level !== undefined);
      if (beside.length === 0) continue;
      dryCorners++;
      expect(y).toBeGreaterThan(Math.min(...beside) - 0.01);
      expect(y).toBeLessThan(Math.max(...beside) + 0.01);
    }
    expect(dryCorners).toBeGreaterThan(10);
  });

  test('covers every corner of the ground that is under water', () => {
    const drawn = new Set(
      triangles(waterMesh(valley, patch))
        .flat()
        .map(([x, , z]) => `${x} ${z}`),
    );
    for (const [x, , z] of triangles(groundMesh(valley, patch)).flat())
      if (valley.waterAt(x, z)) expect(drawn).toContain(`${x} ${z}`);
  });

  test('is nothing where the ground is dry', () => {
    expect(waterMesh(valley, dry).index).toHaveLength(0);
  });
});

describe('the colors of the ground', () => {
  const colorsOf = ({ positions, colors }: Mesh) =>
    Array.from({ length: positions.length / 3 }, (_, i) => ({
      x: positions[3 * i] as number,
      z: positions[3 * i + 2] as number,
      color: [...colors.slice(3 * i, 3 * i + 3)] as Corner,
    }));
  const different = (colors: Corner[]) => new Set(colors.map((c) => c.join(' '))).size;
  const green = (color: Corner) => color[1];

  test('vary gently where the ground is of one kind', () => {
    const colors = colorsOf(groundMesh(valley, dry)).map(({ color }) => color);
    expect(different(colors)).toBeGreaterThan(colors.length / 2);
    const [least, most] = [Math.min(...colors.map(green)), Math.max(...colors.map(green))];
    expect(most / least).toBeGreaterThan(1.1);
    expect(most / least).toBeLessThan(1.7);
  });

  test('change over several metres from one kind of ground to the next', () => {
    const corners = colorsOf(groundMesh(valley, patch));
    const steps = corners.flatMap((a) =>
      corners
        .filter((b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === valley.spacing)
        .map((b) => Math.abs(green(a.color) - green(b.color))),
    );
    // Between the bank and the forest, green differs by 0.11: no two neighbors make that step at once.
    expect(Math.max(...corners.map(({ color }) => green(color)))).toBeGreaterThan(0.2);
    expect(Math.max(...steps)).toBeLessThan(0.08);
  });

  test('are the same each time, and match where two patches meet', () => {
    expect(groundMesh(valley, patch).colors).toEqual(groundMesh(valley, patch).colors);
    const east = { ...patch, column: patch.column + patch.squares };
    const seam = (mesh: Mesh) => colorsOf(mesh).filter(({ x }) => x === 40);
    expect(seam(groundMesh(valley, east))).toEqual(seam(groundMesh(valley, patch)));
  });
});

describe('the hills drawn around the valley', () => {
  const around = surroundMesh(valley);
  const corners = triangles(around).flat();
  const outward = ([x, , z]: Corner) => Math.max(Math.abs(x), Math.abs(z));

  test('begin exactly where the ground ends, so no gap shows between them', () => {
    const inner = corners.filter((c) => Math.abs(outward(c) - valley.half) < 1e-3);
    // Every corner of the grid along all four edges.
    expect(new Set(inner.map(([x, , z]) => `${x} ${z}`)).size).toBe(
      (4 * valley.half * 2) / valley.spacing,
    );
    for (const [x, y, z] of inner) expect(y).toBeCloseTo(valley.groundAt(x, z).height, 4);
    expect(Math.min(...corners.map(outward))).toBeCloseTo(valley.half, 3);
  });

  test('reach far beyond it on every side, and stand high enough to hide the end of the world', () => {
    const far = corners.filter((c) => outward(c) > valley.half + 200);
    expect(far.length).toBeGreaterThan(0);
    const highestInside = 8;
    for (const side of [0, 2])
      for (const sign of [-1, 1]) {
        const there = far.filter((c) => (c[side] as number) * sign > valley.half + 200);
        expect(Math.max(...there.map(([, y]) => y))).toBeGreaterThan(highestInside + 20);
      }
  });

  test('are all seen from above, and cost few triangles', () => {
    for (const triangle of triangles(around)) expect(facesUp(triangle)).toBeGreaterThan(0);
    expect(triangles(around).length).toBeLessThan(20_000);
    expect(around.colors).toHaveLength(around.positions.length);
    expect(around.normals).toHaveLength(around.positions.length);
  });
});

describe('how deep the water that is drawn is', () => {
  test('is known at every corner, so that it can fade out into the bank', () => {
    const { positions, depths = [] } = waterMesh(valley, bank);
    expect(depths.length).toBe(positions.length / 3);
    let shallow = 0;
    depths.forEach((depth, i) => {
      const [x = 0, y = 0, z = 0] = positions.slice(3 * i, 3 * i + 3);
      expect(depth).toBeCloseTo(y - valley.groundAt(x, z).height, 4);
      if (depth <= 0) shallow++;
    });
    // Some corners are on dry land, where nothing of it is to be seen.
    expect(shallow).toBeGreaterThan(5);
  });
});
