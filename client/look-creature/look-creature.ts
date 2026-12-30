import type { Place } from '@terrain/shared/movement/walk.ts';
import { Object3D } from 'three/webgpu';
import type { Capsules } from '../view/capsules.ts';
import type { CameraPlace } from '../view/follow-camera.ts';
import { BODIES, type BodyName } from './body.ts';
import { loadModel, type Model } from './model.ts';
import { Motion } from './motion.ts';

/** Closer than usual, and looking lower, since this is what everyone came to see. The long body needs more room. */
export const LOOK_CAMERAS: Record<BodyName, CameraPlace> = {
  four: { looksAtMetres: 1.1, awayMetres: 5 },
  none: { looksAtMetres: 0.6, awayMetres: 7 },
};

/**
 * Which body to show: the player's own, unless the page's address asks for `?body=four` or `?body=none`. Undefined for
 * plain shapes, which browser tests choose on their own device.
 */
export function chosenBody(address: string, saved: string | null): BodyName | 'own' | undefined {
  const asked = new URLSearchParams(address).get('body') ?? saved;
  if (asked === 'capsule') return undefined;
  return asked === 'none' || asked === 'four' ? asked : 'own';
}

/** Draws the player's own creature with a body that moves. It is a plain shape until the body has loaded. */
export function lookCreature(
  name: BodyName,
  shapes: Capsules,
  groundAt: (x: number, z: number) => { height: number },
): Capsules {
  const { object } = shapes;
  // The plain shape hides once the body has loaded, but trees still have to keep clear of the creature.
  const yours = new Object3D();
  yours.visible = false;
  const motion = new Motion(BODIES[name], groundAt);
  let model: Model | undefined;
  let own: Place | undefined;
  return {
    object,
    yours,
    setup({ quality }) {
      // Nobody has to wait for this to play.
      loadModel(name, quality).then(
        (loaded) => {
          model = loaded;
          object.add(model.object);
        },
        (error) => console.error(error),
      );
    },
    show(you, others) {
      own = you;
      yours.visible = you !== undefined;
      if (you) yours.position.set(you.x, groundAt(you.x, you.z).height, you.z);
      shapes.show(model ? undefined : you, others);
    },
    update({ seconds }) {
      if (!model) return;
      model.object.visible = own !== undefined;
      if (!own) return;
      motion.follow(seconds, own);
      model.show(motion);
    },
  };
}
