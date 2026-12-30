// What a browser test needs to draw the plants' materials alone.
import { uniform } from 'three/tsl';
import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  DataTexture,
  Group,
  Matrix4,
  Vector3,
} from 'three/webgpu';
import { openView } from '../view/view.ts';
import { lookThrough, newSight } from '../world/clearance.ts';
import { outlineOf } from '../world/covering.ts';
import { leafMaterial, many, woodMaterial } from '../world/plant-materials.ts';
import { newTouch } from '../world/touch/bend.ts';
import { undergrowthMaterials } from '../world/undergrowth-materials.ts';

export {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  DataTexture,
  Group,
  leafMaterial,
  lookThrough,
  Matrix4,
  many,
  newSight,
  newTouch,
  openView,
  outlineOf,
  undergrowthMaterials,
  uniform,
  Vector3,
  woodMaterial,
};
