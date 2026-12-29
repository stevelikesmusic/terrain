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

/** A body drawn as plain rounded pieces, for judging how it stands and moves before there is any skin. */
export interface StickBody {
  object: Group;
  /** Moves every piece to where it is in this body, which must be of the same design. */
  pose(body: StandingBody): void;
  /** Paints legs that reach too far into something red. */
  mark(body: StandingBody): void;
}

export function stickBody(body: StandingBody, { color }: Design): StickBody {
  const object = new Group();
  const paint = (value: string | number) =>
    new MeshStandardNodeMaterial({ color: new Color(value), roughness: 0.8 });
  // Pale enough to see the shape of the darkest body.
  const pale = (value: string) => new Color(value).lerp(new Color(0xffffff), 0.45).getHex();
  const [base, legs, wrong] = [paint(pale(color.base)), paint(pale(color.accent)), paint(0xff0000)];
  const pieces = body.volumes.map((volume) => {
    const usual = volume.limb ? legs : base;
    return { usual, ...piece(volume, usual) };
  });
  const black = paint(0x111111);
  const eyes = [-1, 1].map((side) => ({ side, mesh: new Mesh(ball, black) }));
  object.add(...pieces.map(({ group }) => group), ...eyes.map(({ mesh }) => mesh));
  object.traverse((part) => {
    part.castShadow = true;
    part.receiveShadow = true;
  });
  const pose = ({ volumes }: StandingBody) => {
    for (const [i, volume] of volumes.entries()) pieces[i]?.place(volume);
    const head = volumes.find(({ of }) => of === 'head') as Volume;
    const { x, y, z } = head.from;
    const radius = head.fromRadius;
    for (const { side, mesh } of eyes) {
      mesh.scale.setScalar(radius * 0.22);
      mesh.position.set(x + side * radius * 0.7, y + radius * 0.45, z + (head.to.z - z) * 0.6);
    }
  };
  const mark = ({ volumes }: StandingBody) => {
    const touches = touching(volumes);
    volumes.forEach((volume, i) => {
      const drawn = pieces[i];
      for (const mesh of drawn?.meshes ?? [])
        mesh.material = touches.includes(volume) ? wrong : (drawn?.usual ?? base);
    });
  };
  pose(body);
  return { object, pose, mark };
}

/** A piece keeps its shape while it moves. */
function piece(
  { from, to, fromRadius, toRadius, tall }: Volume,
  material: MeshStandardNodeMaterial,
) {
  const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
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
  const meshes = [middle, first, last];
  group.add(...meshes);
  if (tall !== 1) group.scale.set(1, 1, tall);
  const place = (now: Volume) => {
    const start = new Vector3(now.from.x, now.from.y, now.from.z);
    const line = new Vector3(now.to.x, now.to.y, now.to.z).sub(start);
    // Its own up goes along the piece, its x stays level, and the third way is its height.
    group.quaternion.copy(new Quaternion().setFromUnitVectors(UP, line.normalize()));
    // The height of a foot wider than it is long is straight up.
    if (tall !== 1 && line.y === 0 && line.z === 0) group.rotateY(Math.PI / 2);
    group.position.copy(start);
  };
  return { group, meshes, place };
}
