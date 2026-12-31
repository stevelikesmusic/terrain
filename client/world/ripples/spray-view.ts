import { transformNormalToView, vec3 } from 'three/tsl';
import {
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertNodeMaterial,
} from 'three/webgpu';
import type { ScenePart } from '../../view/view.ts';
import type { InWater } from './ripples.ts';
import { Spray } from './spray.ts';

/** How many drops and bubbles are drawn at most. */
const MOST = { high: 90, low: 30 };

/** Draws the drops and bubbles that swimmers stir up with their feet. */
export function sprayView(swimmers: () => readonly InWater[]): ScenePart {
  const material = new MeshLambertNodeMaterial({
    color: 0xe8f6f7,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  // Light goes round and through them, so that they are bright from below as well.
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  const object = new InstancedMesh(new IcosahedronGeometry(1, 1), material, MOST.high);
  object.instanceMatrix.setUsage(DynamicDrawUsage);
  object.frustumCulled = false;
  // Over the surface, through which bubbles are seen, and over the legs that make them.
  object.renderOrder = 2;
  object.count = 0;
  const matrix = new Matrix4();
  let spray: Spray | undefined;

  return {
    object,
    update({ seconds, quality }) {
      spray ??= new Spray(MOST[quality]);
      spray.pass(seconds, swimmers());
      const { dots } = spray;
      for (const [i, { x, y, z, radius }] of dots.entries())
        object.setMatrixAt(i, matrix.makeScale(radius, radius, radius).setPosition(x, y, z));
      object.count = dots.length;
      object.instanceMatrix.needsUpdate = true;
    },
  };
}
