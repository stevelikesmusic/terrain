import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { type Object3D, Vector3 } from 'three/webgpu';
import touch from './touch.json' with { type: 'json' };

/* What a creature's body presses on, seen from above. Anything with a body of this shape can press. */

export interface Toucher {
  /** Where the body is and how it is turned. */
  object: Object3D;
  /** The body's pieces, measured from there. */
  volumes: readonly Volume[];
}

type Spot = { x: number; z: number };

/** One rounded stroke over the ground. */
export interface Press {
  /** `ground` is what lies on the ground, such as feet, and `body` all that reaches low enough to meet a bush. */
  layer: 'ground' | 'body';
  from: Spot;
  to: Spot;
  fromRadius: number;
  toRadius: number;
  /** How hard it presses, from 0 to 1. */
  weight: number;
  /** Which way the creature goes, one long at most, when it goes anywhere. */
  going?: Spot;
}

const underside = ({ from, to, fromRadius, toRadius, tall }: Volume) =>
  Math.min(from.y - fromRadius * tall, to.y - toRadius * tall);

const top = (volumes: readonly Volume[]) =>
  Math.max(0, ...volumes.map((v) => Math.max(v.from.y + v.fromRadius, v.to.y + v.toRadius)));

/** Big and fast creatures move plants more than small, slow ones. */
function weightOf(volumes: readonly Volume[], speed: number) {
  const { least, bigHeightMetres, ofSize, fastMetresPerSecond, ofSpeed } = touch.presses.weight;
  const size = Math.min(1, top(volumes) / bigHeightMetres);
  const pace = Math.min(1, speed / fastMetresPerSecond);
  return Math.min(1, least + size * ofSize + pace * ofSpeed);
}

/** The speed is over the ground, in metres a second. */
export function pressesOf({ object, volumes }: Toucher, speed: number, going?: Spot): Press[] {
  const { spreadMetres, groundBelowMetres, bodyBelowMetres } = touch.presses;
  const weight = weightOf(volumes, speed);
  const point = new Vector3();
  const placed = ({ x, y, z }: Volume['from']): Spot => {
    point.set(x, y, z).applyQuaternion(object.quaternion).add(object.position);
    return { x: point.x, z: point.z };
  };
  return volumes.flatMap((volume) => {
    const low = underside(volume);
    const layers: Press['layer'][] = [];
    if (low < groundBelowMetres) layers.push('ground');
    if (low < bodyBelowMetres) layers.push('body');
    return layers.map((layer) => ({
      layer,
      from: placed(volume.from),
      to: placed(volume.to),
      // Leaves stand out from their plant, so a body meets them from further off than it treads on grass.
      fromRadius: volume.fromRadius + spreadMetres[layer],
      toRadius: volume.toRadius + spreadMetres[layer],
      weight,
      ...(going && { going }),
    }));
  });
}
