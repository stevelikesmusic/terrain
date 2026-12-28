import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import type { ScenePart } from './view.ts';

// A place to walk until the valley is here. This whole file goes when `client/world` has ground and light.

const METRES_ACROSS = 200;

/** The height of the ground, in metres. The valley's own version will also give its slope. */
export function groundAt(x: number, z: number): { height: number } {
  return { height: 3 * Math.exp(-((x - 4) ** 2 + (z - 18) ** 2) / 120) };
}

export function plainHill(): ScenePart {
  const ground = new PlaneGeometry(METRES_ACROSS, METRES_ACROSS, 200, 200).rotateX(-Math.PI / 2);
  const points = ground.getAttribute('position');
  for (let i = 0; i < points.count; i++)
    points.setY(i, groundAt(points.getX(i), points.getZ(i)).height);
  ground.computeVertexNormals();

  const sun = new DirectionalLight(new Color(1, 0.95, 0.85), 3);
  sun.position.set(-4, 2, -1);
  const object = new Group();
  object.add(
    new Mesh(ground, new MeshStandardNodeMaterial({ color: 0x6f9a4a, roughness: 1 })),
    sun,
    new HemisphereLight(0xbcd8ff, 0x6b7a4a, 1),
  );
  return {
    object,
    setup({ scene }) {
      scene.background = new Color(0x8fb8e8);
    },
  };
}
