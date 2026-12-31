import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  type Object3D,
  SphereGeometry,
} from 'three/webgpu';
import { floorOf, type WaterAt } from '../creature/floor.ts';
import type { Mind } from '../creature/mind.ts';
import type { InWater } from '../world/ripples/ripples.ts';
import type { Toucher } from '../world/touch/presses.ts';
import type { ScenePart } from './view.ts';

// Plain shapes that stand in for creatures until bodies are here.

const RADIUS = 0.4;
const HEIGHT = 1.6;

/** How far a body reaches back, ahead, to each side and up, in metres. */
export interface Shape {
  back: number;
  front: number;
  side: number;
  top: number;
}

export interface Capsules extends ScenePart {
  /**
   * Your own creature, which is hidden while you have none. It is turned the way you face, and `userData.shape` says
   * how big it is, as a `Shape`.
   */
  yours: Object3D;
  /** Says where everyone is now. Anyone who is not mentioned is gone. */
  /** `mind` is what your own creature does with its head. */
  show(you: Place | undefined, others: ReadonlyMap<number, Place>, mind?: Mind): void;
  /**
   * Gives your own creature this body. Returns how long and high it is, and how far it reaches from where it stands,
   * in metres. Plain shapes have no body.
   */
  become?(design: Design): { long: number; high: number; reach: number };
  /** Where on the ground what your creature eats has dropped to, if it has. Plain shapes eat nothing. */
  drops?(): { x: number; z: number } | undefined;
  /** The bodies that are in the picture now, which press on what they touch. Plain shapes have none. */
  inPicture?(): (Toucher & { object: Mesh })[];
  /** Those that water carries now, which it answers with rings and a wake. */
  swimmers?(): InWater[];
}

export function capsules(
  groundAt: (x: number, z: number) => { height: number },
  waterAt?: WaterAt,
): Capsules {
  // Nobody knows the bodies behind these shapes, so they all lie in the water as the first creature does.
  const floor = floorOf(starter, groundAt, waterAt);
  const object = new Group();
  const body = new CapsuleGeometry(RADIUS, HEIGHT - 2 * RADIUS, 8, 16).translate(0, HEIGHT / 2, 0);
  const nose = new SphereGeometry(0.15, 12, 8).translate(0, HEIGHT * 0.75, RADIUS);
  const yours = new MeshStandardNodeMaterial({ color: 0xffc020, roughness: 0.8 });
  const theirs = new MeshStandardNodeMaterial({ color: 0xb040d0, roughness: 0.8 });
  const newOne = (material: MeshStandardNodeMaterial) => {
    const one = new Group();
    one.add(new Mesh(body, material), new Mesh(nose, material));
    for (const part of one.children) part.castShadow = part.receiveShadow = true;
    object.add(one);
    return one;
  };
  const put = (one: Group, { x, z, heading }: Place) => {
    one.position.set(x, floor(x, z).height, z);
    one.rotation.y = heading;
  };

  const own = newOne(yours);
  own.visible = false;
  own.userData.shape = { back: -RADIUS, front: RADIUS, side: RADIUS, top: HEIGHT } satisfies Shape;
  // Everyone starts in the same place. Drawn last, yours is the one you see there.
  for (const part of own.children) part.renderOrder = 1;
  const friends = new Map<number, Group>();
  return {
    object,
    yours: own,
    show(you, others) {
      own.visible = you !== undefined;
      if (you) put(own, you);
      for (const [id, one] of friends) {
        if (others.has(id)) continue;
        object.remove(one);
        friends.delete(id);
      }
      for (const [id, place] of others) {
        const one = friends.get(id) ?? newOne(theirs);
        friends.set(id, one);
        put(one, place);
      }
    },
  };
}
