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
import { leafMaterial, many, woodMaterial } from '../world/plant-materials.ts';

export {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  DataTexture,
  Group,
  leafMaterial,
  Matrix4,
  many,
  openView,
  uniform,
  Vector3,
  woodMaterial,
};
