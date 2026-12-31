import {
  Bone,
  type BufferGeometry,
  Euler,
  Group,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three/webgpu';
import { FORWARD, mix, one, RIGHTWARD, turnAbout, vector } from '../creature/numbers.ts';
import type { Quality } from '../view/settings.ts';
import { BODIES, BONE, type BodyName, type Turning } from './body.ts';
import { loadFiles } from './files.ts';
import type { Motion } from './motion.ts';
import {
  type Coat,
  earMaterial,
  eyeMaterial,
  hardMaterial,
  skinMaterial,
  skinSettings,
} from './skin.ts';

const COATS: Record<BodyName, Coat> = {
  four: { flank: 0xbf6a3c, saddle: 0x3a2440, spot: 0xf0b45e, belly: 0xf0c9a0 },
  none: { flank: 0xc9a24a, saddle: 0x2a2f58, spot: 0xf4e2b0, belly: 0xf2dcb8 },
};
const FULL_SIZE = new Vector3(1, 1, 1);

export interface Model {
  object: Object3D;
  /** Shows the creature as it is now. */
  show(motion: Motion): void;
}

/** Loads everything that is drawn of a creature. It is five meshes, since each costs a phone time in every frame. */
export async function loadModel(name: BodyName, quality: Quality): Promise<Model> {
  const body = BODIES[name];
  const files = await loadFiles(name, quality);
  const at = skinSettings({
    inPattern: vector(body.heartInPattern),
    radius: body.heart.radius,
  });
  const object = new Group();
  const bones: Bone[] = [];
  const inverses: Matrix4[] = [];
  const addBone = (made: Matrix4) => {
    const bone = new Bone();
    bone.matrixAutoUpdate = false;
    bones.push(bone);
    inverses.push(made.invert());
    return bone;
  };
  const joints = body.joints.map(vector);
  for (const { x, y, z } of joints) addBone(new Matrix4().makeTranslation(x, y, z));

  /** Where things on the head are, seen from the head's own joint. */
  const neckToHead = one(joints, BONE.head).clone().negate();
  const inHead = ({ at: spot, turn }: Turning) => {
    const [x = 0, y = 0, z = 0, w = 1] = turn;
    return { spot: vector(spot).add(neckToHead), rest: new Quaternion(x, y, z, w) };
  };
  const madeAt = ({ at: spot, turn }: Turning) => {
    const [x = 0, y = 0, z = 0, w = 1] = turn;
    return new Matrix4().compose(vector(spot), new Quaternion(x, y, z, w), FULL_SIZE);
  };
  // After the bones of the body come those of the lids, upper and lower for each eye, and then of the ears.
  const lids = body.eyes.map((eye) => ({
    ...inHead(eye),
    upper: addBone(madeAt(eye)),
    lower: addBone(madeAt(eye)),
  }));
  const ears = body.ears.map((ear) => ({ ...inHead(ear), bone: addBone(madeAt(ear)) }));

  const skeleton = new Skeleton(bones, inverses);
  const addSkinned = (geometry: BufferGeometry, material: Material) => {
    const mesh = new SkinnedMesh(geometry, material);
    // Its bones carry it far from where it was made, so its size there says nothing about where it can be seen.
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.bind(skeleton, new Matrix4());
    object.add(mesh);
  };
  object.add(...bones);
  addSkinned(files.skin, skinMaterial(files.scales, at, COATS[name], quality));
  addSkinned(files.hard, hardMaterial());
  addSkinned(files.ears, earMaterial(files.scales, at));
  const eyeball = eyeMaterial(at);
  const eyes = body.eyes.map((eye) => {
    const ball = new Mesh(files.eye, eyeball);
    ball.matrixAutoUpdate = false;
    ball.receiveShadow = true;
    object.add(ball);
    return { ...inHead(eye), ball, size: new Vector3().setScalar(eye.radius) };
  });

  return {
    object,
    show({ ownBones, signs, size }) {
      object.scale.setScalar(size);
      ownBones.forEach(({ spot, turn }, i) => {
        one(bones, i).matrix.compose(spot, turn, FULL_SIZE);
      });
      const head = one(bones, BONE.head).matrix;
      const onHead = (part: Object3D, spot: Vector3, turn: Quaternion, scale = FULL_SIZE) => {
        part.matrix.compose(spot, turn, scale).premultiply(head);
        part.matrixWorldNeedsUpdate = true;
      };
      const open = {
        upper: -mix(0.9 + signs.run * 0.05, 0, signs.shut),
        lower: mix(0.8, 0.03, signs.shut),
      };
      for (const { spot, rest, upper, lower } of lids) {
        onHead(upper, spot, rest.clone().multiply(turnAbout(RIGHTWARD, open.upper)));
        onHead(lower, spot, rest.clone().multiply(turnAbout(RIGHTWARD, open.lower)));
      }
      eyes.forEach(({ ball, spot, rest, size: scale }, i) => {
        const aside = signs.eyes.aside + (i === 0 ? -0.17 : 0.17);
        const looks = new Quaternion().setFromEuler(new Euler(signs.eyes.up, aside, 0));
        onHead(ball, spot, rest.clone().multiply(looks), scale);
      });
      ears.forEach(({ bone, spot, rest }, i) => {
        const turn = turnAbout(RIGHTWARD, one(signs.ears, i))
          .multiply(rest)
          .multiply(turnAbout(FORWARD, signs.nod * 1.5));
        onHead(bone, spot, turn);
      });

      at.seconds.value = signs.seconds;
      at.breath.value = signs.breath;
      at.beat.value = signs.beat;
      at.sinceBeat.value = signs.sinceBeat;
      at.jiggle.value = signs.jiggle;
      at.heart.value.copy(signs.heart).multiplyScalar(size);
      at.heartRadius.value = body.heart.radius * size;
    },
  };
}
