import { attribute, color, positionGeometry, smoothstep } from 'three/tsl';
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import type { ScenePart } from '../../view/view.ts';
import { type InWater, Ripples } from './ripples.ts';

/** How many rings are drawn at most. */
const MOST = { high: 60, low: 28 };
/** This far above the surface, or the two would flicker. */
const ABOVE = 0.012;

/** Draws the rings and the wake of everyone who is in the water. */
export function ripplesView(swimmers: () => readonly InWater[]): ScenePart {
  const flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const strengths = new InstancedBufferAttribute(new Float32Array(MOST.high), 1);
  strengths.setUsage(DynamicDrawUsage);
  flat.setAttribute('strength', strengths);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.colorNode = color(0xdff3f5);
  // A soft ring just inside the edge of the square.
  const away = positionGeometry.xz.length();
  const ring = smoothstep(0.82, 0.93, away).mul(smoothstep(1, 0.95, away));
  material.opacityNode = ring.mul(attribute('strength', 'float'));
  const object = new InstancedMesh(flat, material, MOST.high);
  object.instanceMatrix.setUsage(DynamicDrawUsage);
  object.frustumCulled = false;
  // After the water, which it lies on.
  object.renderOrder = 1;
  object.count = 0;
  const matrix = new Matrix4();
  let ripples: Ripples | undefined;

  return {
    object,
    update({ seconds, quality }) {
      ripples ??= new Ripples(MOST[quality]);
      ripples.pass(seconds, swimmers());
      const { rings } = ripples;
      rings.forEach(({ x, z, level, radius, strength }, i) => {
        matrix.makeScale(radius, 1, radius).setPosition(x, level + ABOVE, z);
        object.setMatrixAt(i, matrix);
        strengths.setX(i, strength);
      });
      object.count = rings.length;
      object.instanceMatrix.needsUpdate = true;
      strengths.needsUpdate = true;
    },
  };
}
