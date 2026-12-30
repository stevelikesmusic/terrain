import { uniform } from 'three/tsl';
import { Color } from 'three/webgpu';

/** What High's air and the water's surface are told about an eye that is under water. */
export const waterAir = {
  /** 1 while the camera is under water, and 0 above it. */
  under: uniform(0),
  /** The color of the surface seen from below, where the sky comes through it. */
  surface: uniform(new Color()),
};
