import type { BufferGeometry } from 'three/webgpu';
import type { Point } from './shapes.ts';

/** What one plant to eat looks like, at size 1, with its foot at the middle. */
export interface FoodModel {
  /** Everything that stays when it is eaten. */
  plant: BufferGeometry;
  /** One helping, about its own middle. */
  fruit: BufferGeometry;
  /** Where each helping grows, each known by its number here. */
  fruitAt: readonly Point[];
}
