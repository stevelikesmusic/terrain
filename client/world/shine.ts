import { cameraPosition, dot, normalize, positionWorld, saturate, uniform } from 'three/tsl';
import { Color, type Node, Vector3 } from 'three/webgpu';

/** Where High's strong light comes from just now, for what is lit from behind: leaves and grass. */
export const shine = {
  toLight: uniform(new Vector3(0, 1, 0)),
  /** The light's color times how much of it comes through a leaf. Black where nothing does. */
  through: uniform(new Color(0, 0, 0)),
};

/** The light that comes through a leaf of this color to an eye looking toward the sun. */
export function shining(color: Node<'vec3'>) {
  const look = normalize(positionWorld.sub(cameraPosition));
  return color.mul(shine.through).mul(saturate(dot(look, shine.toLight)).pow(3));
}
