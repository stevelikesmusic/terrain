import {
  abs,
  attribute,
  color,
  dot,
  float,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  time,
} from 'three/tsl';
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import type { ScenePart } from '../../view/view.ts';
import { type InWater, Ripples } from './ripples.ts';

/** How many rings are drawn at most. */
const MOST = { high: 60, low: 28 };
/** This far above the surface, or the two would flicker. */
const ABOVE = 0.012;

/** The water's own small waves, from -1 to 1. They bend and break the rings, which would look drawn otherwise. */
function chop(calm: boolean) {
  const { x, z } = positionWorld;
  const moved = calm ? float(0) : time;
  const one = sin(
    x
      .mul(5.1)
      .add(sin(z.mul(3.3)).mul(1.4))
      .add(moved.mul(1.3)),
  );
  const other = sin(
    z
      .mul(6.3)
      .add(sin(x.mul(2.7)).mul(1.7))
      .sub(moved),
  );
  return one.mul(other);
}

/** Draws the rings and the wake of everyone who is in the water. With `calm`, the small waves in them hold still. */
export function ripplesView(
  swimmers: () => readonly InWater[],
  { calm }: { calm: boolean },
): ScenePart {
  const flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const looks = new InstancedBufferAttribute(new Float32Array(MOST.high * 4), 4);
  const ways = new InstancedBufferAttribute(new Float32Array(MOST.high * 2), 2);
  for (const each of [looks, ways]) each.setUsage(DynamicDrawUsage);
  flat.setAttribute('look', looks);
  flat.setAttribute('going', ways);
  const material = new MeshLambertNodeMaterial({ transparent: true, depthWrite: false });
  material.colorNode = color(0xdff3f5);

  const { x: strength, y: soft, z: ahead, w: around } = attribute<'vec4'>('look', 'vec4');
  const waves = chop(calm);
  const out = positionGeometry.xz;
  const away = out.length();
  const line = smoothstep(
    0,
    soft,
    abs(away.add(waves.mul(0.05)).sub(float(0.92).sub(soft))),
  ).oneMinus();
  const along = dot(out.div(away.max(0.001)), attribute<'vec2'>('going', 'vec2'));
  const part = smoothstep(0, around, abs(along.sub(ahead))).oneMinus();
  const inside = smoothstep(0.9, 1, away).oneMinus();
  material.opacityNode = line.mul(part).mul(inside).mul(strength).mul(waves.mul(0.45).add(0.75));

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
      for (const [i, ring] of rings.entries()) {
        const { x, z, level, radius, going } = ring;
        matrix.makeScale(radius, 1, radius).setPosition(x, level + ABOVE, z);
        object.setMatrixAt(i, matrix);
        looks.setXYZW(i, ring.strength, ring.soft, ring.ahead, ring.around);
        ways.setXY(i, going.x, going.z);
      }
      object.count = rings.length;
      for (const each of [object.instanceMatrix, looks, ways]) each.needsUpdate = true;
    },
  };
}
