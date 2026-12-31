import { pathsOf } from '@terrain/shared/world/paths.ts';
import { plantsOf } from '@terrain/shared/world/plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import { texture, vec2 } from 'three/tsl';
import { DataTexture, LinearFilter, type Node, RGFormat } from 'three/webgpu';
import { groundCover } from './ground-cover.ts';

type Valley = ReturnType<typeof theValley>;

function build(valley: Valley) {
  const trees = plantsOf(valley, 'tree');
  const cover = groundCover(valley, pathsOf(valley, trees), trees);
  const map = new DataTexture(cover.data, cover.side, cover.side, RGFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return {
    at: cover.at,
    /** The dirt, in x, and the shade, in y, at this place over the ground. */
    sampled: (place: Node<'vec2'>) =>
      texture(map, place.add(vec2(valley.half + 0.5)).div(cover.side), 0).xy,
  };
}

let built: ReturnType<typeof build> | undefined;

/** The valley's paths and tree shade, for High, worked out when first asked for. */
export function theCover(valley: Valley) {
  built ??= build(valley);
  return built;
}
