import { readFileSync } from 'node:fs';
import map from '@terrain/shared/world/valley.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';

type Point = [number, number, number];

/** The triangles of each model in a `glb` file, by its name. */
function models(file: string): Map<string, Point[][]> {
  const bytes = readFileSync(new URL(`../public/plants/${file}`, import.meta.url));
  const length = bytes.readUInt32LE(12);
  const scene = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const data = bytes.subarray(28 + length);
  const start = (accessor: number) => {
    const { bufferView, byteOffset = 0, componentType, count } = scene.accessors[accessor];
    const view = scene.bufferViews[bufferView];
    return {
      at: (view.byteOffset ?? 0) + byteOffset,
      stride: view.byteStride,
      componentType,
      count,
    };
  };
  return new Map(
    scene.nodes.map(({ name, mesh }: { name: string; mesh: number }) => {
      const { attributes, indices } = scene.meshes[mesh].primitives[0];
      const places = start(attributes.POSITION);
      const corners = start(indices);
      const corner = (i: number): Point => {
        const index =
          corners.componentType === 5125
            ? data.readUInt32LE(corners.at + i * 4)
            : data.readUInt16LE(corners.at + i * 2);
        const at = places.at + index * (places.stride ?? 12);
        return [data.readFloatLE(at), data.readFloatLE(at + 4), data.readFloatLE(at + 8)];
      };
      const triangles = Array.from({ length: corners.count / 3 }, (_, t) => [
        corner(t * 3),
        corner(t * 3 + 1),
        corner(t * 3 + 2),
      ]);
      return [name, triangles];
    }),
  );
}

/** How far from the plant's own spot a model's skin is, all round, at this height. */
function around(triangles: Point[][], height: number): number[] {
  return triangles.flatMap((corners) =>
    corners.flatMap(([x, y, z], i) => {
      const [u, v, w] = corners[(i + 1) % 3] as Point;
      if ((y - height) * (v - height) >= 0) return [];
      const share = (height - y) / (v - y);
      return [Math.hypot(x + (u - x) * share, z + (w - z) * share)];
    }),
  );
}

const { stops, largest } = map.plants.tree;

/** The heights at which creatures meet trunks, in the model's own size, from a small one to a tall one. */
const HEIGHTS = [0.3, 0.6, 1, 1.4];

describe.each(['plants.glb', 'plants_low.glb'])('the trunks in %s', (file) => {
  const trunks = [...models(file)].filter(([name]) => name.startsWith('trunk'));

  it.each(trunks)('%s is as thick as what stops you, where you meet it', (_, triangles) => {
    for (const height of HEIGHTS) {
      const skin = around(triangles, height);
      // No further than a hand's width into or out of the trunk that is seen, for the largest tree.
      expect(Math.max(...skin) - stops).toBeLessThan(0.15 / largest);
      expect(stops - Math.min(...skin)).toBeLessThan(0.15 / largest);
    }
  });
});

describe.each(['plants.glb', 'plants_low.glb'])('the low branch in %s', (file) => {
  const all = models(file);
  const corners = (name: string) => (all.get(name) ?? []).flat();
  const { out, wide } = map.plants.tree.bough;

  it('hangs its leaves no higher than the rules say, and hardly lower', () => {
    const lowest = Math.min(...corners('boughLeaves').map(([, y]) => y));
    // The rules count from 0. A little of the bunch hangs below that, so what is seen is never out of reach.
    expect(lowest).toBeLessThan(-0.05);
    expect(lowest).toBeGreaterThan(-0.2);
  });

  it('spreads its leaves as far as they are picked', () => {
    for (const way of [-1, 1])
      for (const axis of [0, 2])
        expect(
          Math.max(...corners('boughLeaves').map((c) => way * (c[axis] as number))),
        ).toBeGreaterThan(wide);
  });

  it('grows out of its trunk', () => {
    const nearest = Math.min(...corners('boughWood').map(([x]) => x));
    expect(nearest).toBeLessThan(-out + 0.1);
    expect(nearest).toBeGreaterThan(-out - 0.3);
  });
});
