import { readFileSync } from 'node:fs';

export type Point = [number, number, number];

/** The triangles of each plant model in a `glb` file, by its name. */
export function models(file: string): Map<string, Point[][]> {
  const bytes = readFileSync(new URL(`../../client/public/plants/${file}`, import.meta.url));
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
