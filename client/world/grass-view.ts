import {
  attribute,
  fract,
  length,
  mix,
  positionGeometry,
  sin,
  smoothstep,
  texture,
  transformNormalToView,
  varying,
  vec3,
} from 'three/tsl';
import {
  type BufferAttribute,
  type BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshLambertNodeMaterial,
  type Node,
  type Texture,
} from 'three/webgpu';
import { cellsInSight } from './grass-cells.ts';
import { keptHeight } from './grazed.ts';
import type { View } from './plant-choice.ts';
import { linear, type Scene, swayed } from './plant-materials.ts';
import { shining } from './shine.ts';
import { chance } from './sky-light.ts';
import { trodden } from './touch/trodden.ts';

/* The grass: tufts that stay where they are in the world. */

interface Field {
  tile: number;
  /** Nothing grows nearer than this to the middle, where a finer field is. */
  inside: number;
  tall: number;
  /** How many blocks along each side it is cut into, to leave out those out of sight. */
  cells: number;
  edge: Edge;
}

/**
 * How a field thins out, in shares of its width. Each tuft ends somewhere within `scatter` of half the width, and
 * shrinks away over `over`. A field around a finer one grows in between the two shares in `inside`.
 */
interface Edge {
  scatter: number;
  over: number;
  inside: number[];
}

/** A field of grass, as blocks of tufts. */
interface Grass {
  meshes: Mesh[];
  /** Hides the blocks that are out of sight. */
  look(around: { x: number; z: number }, view: View): void;
}

/** Broad patches of fresher and of drier grass, as a meadow has: what the color is multiplied by. */
function patches(at: Node<'vec2'>) {
  const patch = varying(
    sin(at.x.mul(0.21).add(sin(at.y.mul(0.13)).mul(2))).mul(
      sin(at.y.mul(0.17).add(at.x.mul(0.07))),
    ),
  );
  const fresher = patch.mul(0.22).add(1);
  return vec3(fresher, fresher, patch.mul(-0.2).add(1));
}

/**
 * Tufts of grass that stay where they are in the world, while the square of them that is drawn moves with your
 * creature: a tuft that drops off one side comes back on the other.
 */
export function grass(
  scene: Scene,
  model: BufferGeometry,
  count: number,
  { tile, inside, tall, cells, edge: thins }: Field,
  ground: { texture: Texture; side: number; half: number; spacing: number },
  lush: boolean,
  dirtAt?: (place: Node<'vec2'>) => Node<'float'>,
): Grass {
  const each = Math.round(count / (cells * cells));
  /**
   * The tufts of one block, the same every time. Where they stand is spread evenly, by stepping round each side
   * with numbers that never line up. How they are turned and how tall they are is scattered, or the tufts that
   * end early would line up in stripes.
   */
  const blockGeometry = (block: number) => {
    const geometry = new InstancedBufferGeometry();
    geometry.index = model.index;
    for (const name of ['position', 'color'])
      geometry.setAttribute(name, model.getAttribute(name) as BufferAttribute);
    geometry.instanceCount = each;
    const corner = [block % cells, Math.floor(block / cells)];
    const tufts = Float32Array.from({ length: each * 4 }, (_, i) => {
      const n = block * each + Math.floor(i / 4);
      if (i % 4 >= 2) return chance(2 * n + (i % 4));
      const share = (n * ([0.7548776662, 0.5698402909][i % 4] as number)) % 1;
      return ((corner[i % 4] as number) + share) / cells;
    });
    return geometry.setAttribute('tuft', new InstancedBufferAttribute(tufts, 4));
  };

  const tuft = attribute('tuft', 'vec4');
  const around = scene.focus.xz;
  const at = fract(tuft.xy.sub(around.div(tile)))
    .sub(0.5)
    .mul(tile)
    .add(around);
  const where = at.add(ground.half).div(ground.spacing).add(0.5).div(ground.side);
  const here = texture(ground.texture, where, 0);
  const away = length(at.sub(around));
  // Where tufts are many, each ends at its own distance, so that the grass has no edge to see. Where they are
  // few, that would leave too little of it.
  const end = fract(tuft.z.mul(7.31))
    .mul(thins.scatter)
    .add(0.5 - thins.scatter)
    .mul(tile);
  const [bare = 0, grown = 0] = thins.inside;
  const edge = smoothstep(end, end.sub(tile * thins.over), away).mul(
    inside > 0 ? smoothstep(inside * bare, inside * grown, away) : 1,
  );
  // None grows on a path.
  const share = dirtAt ? here.g.mul(dirtAt(at).mul(2).oneMinus().max(0)) : here.g;
  const grows = smoothstep(0, 0.2, share.sub(tuft.w.mul(0.9)));
  const full = grows.mul(edge).mul(tuft.w.mul(0.5).add(0.8)).mul(tall);
  const size = scene.grazed ? full.mul(keptHeight(scene.grazed, at)) : full;
  const turn = tuft.z.mul(6.283);
  const [cos, sine] = [turn.cos(), turn.sin()];
  const p = positionGeometry;
  const turned = vec3(p.x.mul(cos).add(p.z.mul(sine)), p.y, p.z.mul(cos).sub(p.x.mul(sine)));
  const foot = vec3(at.x, here.r, at.y);

  const material = new MeshLambertNodeMaterial({ side: DoubleSide });
  const blades = turned.mul(size).add(swayed(scene, foot, 0.07).mul(size));
  if (scene.touch) {
    // Trodden grass lies down, and parts to the sides.
    const { flat, aside } = trodden(scene.touch, at);
    const laid = aside.mul(blades.y);
    material.positionNode = foot.add(
      vec3(blades.x.add(laid.x), blades.y.mul(flat.oneMinus()), blades.z.add(laid.y)),
    );
  } else material.positionNode = foot.add(blades);
  const painted = varying(attribute('color', 'vec3'));
  const own = varying(tuft.w);
  // Fresher and brighter on High.
  const [pale, deep, yellowed, root] = lush
    ? [0xa9c94a, 0x63a838, 0xc4c058, 0x35581c]
    : [0x8fa443, 0x558a36, 0xb9b45a, 0x26401a];
  // Some tufts have gone a little yellow, as in any meadow.
  const tip = mix(
    mix(linear(pale), linear(deep), own),
    linear(yellowed),
    smoothstep(0.72, 1, fract(own.mul(5.7))).mul(0.7),
  );
  const blade = mix(linear(root), tip, painted.x.mul(0.9).add(0.06)).mul(
    painted.z.mul(0.8).add(0.85),
  );
  material.colorNode = lush ? blade.mul(patches(at)) : blade;
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  // The sun comes through the blades, most at their thin tips.
  if (lush) material.emissiveNode = shining(tip).mul(painted.x);
  // Too short to hide anything, so none of it is cleared out of the way.
  const meshes = Array.from({ length: cells * cells }, (_, block) => {
    const mesh = new Mesh(blockGeometry(block), material);
    mesh.frustumCulled = false;
    return mesh;
  });
  return {
    meshes,
    look(around, view) {
      const seen = new Set(cellsInSight(cells, tile, around, view));
      for (const [block, mesh] of meshes.entries()) mesh.visible = seen.has(block);
    },
  };
}
