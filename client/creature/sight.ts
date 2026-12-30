import { type Camera, Frustum, Matrix4, Sphere, Vector3 } from 'three/webgpu';

/** So much further round a body still counts, in metres, since its shadow falls beside it. */
const SHADOW = 1.5;

/** What the camera sees in this frame. */
export class InSight {
  readonly #frustum = new Frustum();
  readonly #from = new Vector3();
  readonly #sphere = new Sphere();

  look(camera: Camera) {
    // It was moved for this frame already, and the picture only works that out when it is drawn.
    camera.updateMatrixWorld();
    this.#from.setFromMatrixPosition(camera.matrixWorld);
    this.#frustum.setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
    );
  }

  has({ at, reach }: { at: Vector3; reach: number }) {
    this.#sphere.set(at, reach + SHADOW);
    return this.#frustum.intersectsSphere(this.#sphere);
  }

  farTo(at: Vector3) {
    return this.#from.distanceTo(at);
  }
}
