import type { Design } from '@terrain/shared/design/format.ts';
import {
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import { touching } from '../../creature/overlap.ts';
import type { StandingBody } from '../../creature/standing.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';

const ball = new SphereGeometry(1, 16, 12);
const UP = new Vector3(0, 1, 0);

/** Draws a body as plain rounded pieces, for judging its pose before there is any skin. Legs that touch are red. */
export function stickBody({ volumes }: StandingBody, { color }: Design): Group {
  const body = new Group();
  const paint = (value: string | number) =>
    new MeshStandardNodeMaterial({ color: new Color(value), roughness: 0.8 });
  // Pale enough to see the shape of the darkest body.
  const pale = (value: string) => new Color(value).lerp(new Color(0xffffff), 0.45).getHex();
  const [base, legs, wrong] = [paint(pale(color.base)), paint(pale(color.accent)), paint(0xff0000)];
  const touches = touching(volumes);
  for (const volume of volumes) {
    const material = touches.includes(volume) ? wrong : volume.limb ? legs : base;
    body.add(piece(volume, material));
  }

  const head = volumes.find(({ of }) => of === 'head') as Volume;
  const black = paint(0x111111);
  for (const side of [-1, 1]) {
    const eye = new Mesh(ball, black);
    const radius = head.fromRadius;
    eye.scale.setScalar(radius * 0.22);
    const { x, y, z } = head.from;
    eye.position.set(x + side * radius * 0.7, y + radius * 0.45, z + (head.to.z - z) * 0.6);
    body.add(eye);
  }
  body.traverse((part) => {
    part.castShadow = true;
    part.receiveShadow = true;
  });
  return body;
}

function piece(
  { from, to, fromRadius, toRadius, tall }: Volume,
  material: MeshStandardNodeMaterial,
) {
  const start = new Vector3(from.x, from.y, from.z);
  const line = new Vector3(to.x, to.y, to.z).sub(start);
  const length = line.length();
  const group = new Group();
  const middle = new Mesh(
    new CylinderGeometry(toRadius, fromRadius, length, 16, 1, true),
    material,
  );
  middle.position.y = length / 2;
  const [first, last] = [new Mesh(ball, material), new Mesh(ball, material)];
  first.scale.setScalar(fromRadius);
  last.scale.setScalar(toRadius);
  last.position.y = length;
  group.add(middle, first, last);
  // Its own up goes along the piece, its x stays level, and the third way is its height.
  group.quaternion.copy(new Quaternion().setFromUnitVectors(UP, line.normalize()));
  // The height of a foot wider than it is long is straight up.
  if (tall !== 1 && line.y === 0 && line.z === 0) group.rotateY(Math.PI / 2);
  if (tall !== 1) group.scale.set(1, 1, tall);
  group.position.copy(start);
  return group;
}
