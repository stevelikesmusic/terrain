import { positionWorld, smoothstep, uniform } from 'three/tsl';
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import { NUMBERS } from '../creature/skin/dress.ts';
import { wearSkin } from '../creature/skin/skin-material.ts';
import type { ScenePart } from '../view/view.ts';
import { depthUnder } from './water-light.ts';
import water from './water.json' with { type: 'json' };

type Waters = Parameters<typeof depthUnder>[0];

/** Metres below the ground, where nobody sees it. */
const HIDDEN = -1000;

/**
 * Lets creatures be seen through the top of the water. The surface hides what is under it by how deep the river is, a
 * leg just below it as much as the bottom. So what a creature has under water is drawn again over the surface, fainter
 * the deeper it is. The river stays as it is, and nothing has to know how deep the picture is, which is slow to ask.
 */
export function clearWaterView(
  valley: Waters,
  inPicture: () => readonly { object: Mesh }[],
): ScenePart {
  const { atSurface, goneAtMetres } = water.clear;
  const level = uniform(0).onObjectUpdate(({ object }) => object?.userData.level ?? 0);
  const deep = level.sub(positionWorld.y);
  const material = new MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    // It lies exactly on the creature itself, and would flicker without a hair's breadth between them. With more, what is
    // hidden just inside a joint shows as a dark line.
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -4,
  });
  wearSkin(material);
  material.opacityNode = smoothstep(0, goneAtMetres, deep)
    .oneMinus()
    .mul(atSurface)
    .mul(smoothstep(0, 0.01, deep));

  const nothing = new BufferGeometry();
  for (const [name, each] of Object.entries({ position: 3, normal: 3, ...NUMBERS }))
    nothing.setAttribute(name, new BufferAttribute(new Float32Array(3 * each), each));
  nothing.setIndex([0, 1, 2]);
  const object = new Group();
  const add = () => {
    const mesh = new Mesh<BufferGeometry>(nothing, material);
    mesh.position.y = HIDDEN;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    // After the surface, and before what lies on it.
    mesh.renderOrder = 0.5;
    object.add(mesh);
    return mesh;
  };
  // A material takes a moment to get ready when it is first drawn, so one is drawn out of sight from the start.
  const meshes = [add()];

  return {
    object,
    update({ camera }) {
      const isUnder = depthUnder(valley, camera.position) !== undefined;
      const wet = isUnder
        ? []
        : inPicture().flatMap(({ object: body }) => {
            const at = valley.waterAt(body.position.x, body.position.z);
            return at ? [{ body, level: at.level }] : [];
          });
      while (meshes.length < wet.length) meshes.push(add());
      for (const [i, mesh] of meshes.entries()) {
        const one = wet[i];
        if (!one) {
          mesh.geometry = nothing;
          mesh.position.y = HIDDEN;
          continue;
        }
        mesh.geometry = one.body.geometry;
        mesh.position.copy(one.body.position);
        mesh.quaternion.copy(one.body.quaternion);
        mesh.userData.level = one.level;
      }
    },
  };
}
