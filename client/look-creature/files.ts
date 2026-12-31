import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  NoColorSpace,
  RepeatWrapping,
  type Texture,
} from 'three/webgpu';
import type { Quality } from '../view/settings.ts';
import { BODIES, type BodyName, type Piece } from './body.ts';
import { one } from '../creature/numbers.ts';

const url = {
  four: {
    high: new URL('./files/four-legs-high.bin', import.meta.url).href,
    low: new URL('./files/four-legs-low.bin', import.meta.url).href,
  },
  none: {
    high: new URL('./files/no-legs-high.bin', import.meta.url).href,
    low: new URL('./files/no-legs-low.bin', import.meta.url).href,
  },
  scales: {
    high: new URL('./files/skin-high.png', import.meta.url).href,
    low: new URL('./files/skin-low.png', import.meta.url).href,
  },
};

async function get(address: string): Promise<Response> {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`A file of the creature was answered with ${answer.status}`);
  return answer;
}

/** All that is drawn of a creature, and the picture of its scales. */
export async function loadFiles(name: BodyName, quality: Quality) {
  const [file, scales] = await Promise.all([
    get(url[name][quality]).then((answer) => answer.arrayBuffer()),
    loadScales(url.scales[quality], quality),
  ]);
  const { pattern, versions } = BODIES[name];
  const read = reader(file, pattern);
  const { skin, hard, ears, eye } = versions[quality];
  // They follow each other in the file in this order.
  return { skin: read(skin), hard: read(hard), ears: read(ears), eye: read(eye), scales };
}

async function loadScales(address: string, quality: Quality): Promise<Texture> {
  const answer = await get(address);
  // These are directions, not colors, so nothing may adjust them.
  const picture = await createImageBitmap(await answer.blob(), {
    colorSpaceConversion: 'none',
    imageOrientation: 'flipY',
  });
  const scales = new CanvasTexture(picture);
  // It is turned over already.
  scales.flipY = false;
  scales.wrapS = RepeatWrapping;
  scales.wrapT = RepeatWrapping;
  scales.anisotropy = quality === 'low' ? 2 : 8;
  scales.colorSpace = NoColorSpace;
  return scales;
}

/** Reads one mesh after another. `pattern` is the way from a point to its place in the painted pattern. */
function reader(file: ArrayBuffer, pattern: number[]) {
  let at = 0;
  const next = (bytes: number) => {
    at += bytes;
    return at - bytes;
  };
  return ({ vertices, corners, smallest, largest }: Piece): BufferGeometry => {
    const spots = new Uint16Array(file, next(vertices * 6), vertices * 3);
    const outward = new Int16Array(file, next(vertices * 6), vertices * 3);
    const index = new Uint16Array(file, next(corners * 2), corners);
    const four = () => new Uint8Array(file, next(vertices * 4), vertices * 4);
    const [bones, weights, shape, region] = [four(), four(), four(), four()];
    // Each mesh starts at a multiple of four bytes.
    next((4 - (at % 4)) % 4);

    const position = Float32Array.from(spots, (spot, i) => {
      const [least, most] = [one(smallest, i % 3), one(largest, i % 3)];
      return least + (spot / 65535) * (most - least);
    });
    const normal = Float32Array.from(outward, (value) => value / 32767);
    const tangent = new Float32Array(vertices * 4);
    for (let v = 0; v < vertices; v++)
      tangent.set([...alongSkin(normal.subarray(v * 3, v * 3 + 3)), 1], v * 4);
    const painted = position.map((value, i) => value + one(pattern, i % 3));
    return new BufferGeometry()
      .setAttribute('position', new BufferAttribute(position, 3))
      .setAttribute('normal', new BufferAttribute(normal, 3))
      .setAttribute('tangent', new BufferAttribute(tangent, 4))
      .setAttribute('pattern', new BufferAttribute(painted, 3))
      .setAttribute('skinIndex', new BufferAttribute(Uint16Array.from(bones), 4))
      .setAttribute('skinWeight', new BufferAttribute(weights, 4, true))
      .setAttribute('shape', new BufferAttribute(shape, 4, true))
      .setAttribute('region', new BufferAttribute(region, 4, true))
      .setIndex(new BufferAttribute(index, 1));
  };
}

/** Any steady direction along the skin. It carries the fine relief of the scales when the skin bends. */
function alongSkin([x = 0, y = 0, z = 0]: Float32Array): [number, number, number] {
  const flat = Math.hypot(z, x);
  if (flat >= 0.05) return [z / flat, 0, -x / flat];
  const up = -x / (y || 1);
  const size = Math.hypot(1, up);
  return [1 / size, up / size, 0];
}
