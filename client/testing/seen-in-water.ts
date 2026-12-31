import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  Color,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import { type ScenePart, openView } from '../view/view.ts';
import { clearWaterView } from '../world/water-clear.ts';

/** An orange box as wide as the picture lies half a metre under blue water. A red post stands before its right half. */
export async function showInWater(quality: 'high' | 'low') {
  const geometry = new BoxGeometry(4, 0.4, 0.4);
  const orange = new Color(0xff8800);
  const colors = Array.from({ length: geometry.getAttribute('position').count }, () => [
    ...orange,
  ]).flat();
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  const body = new Mesh(geometry, new MeshStandardNodeMaterial({ vertexColors: true }));
  body.position.y = -0.4;
  const surface = new Mesh(
    new PlaneGeometry(20, 20).rotateX(-Math.PI / 2),
    new MeshBasicNodeMaterial({
      color: 0x2255aa,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const post = new Mesh(new BoxGeometry(1, 3, 0.2), new MeshBasicNodeMaterial({ color: 0xff0000 }));
  post.position.set(1, 0, 1);
  const scene: ScenePart = {
    object: new Group().add(body, surface, post, new AmbientLight(0xffffff, 3)),
  };
  const settings = { quality, showFrameRate: false, forceWebGL: true };
  await openView(
    settings,
    [scene, clearWaterView({ waterAt: () => ({ level: 0 }) }, () => [{ object: body }])],
    {
      beforeFrame(_, camera) {
        camera.position.set(0, 2.5, 4);
        camera.lookAt(0, -0.4, 0);
        return 0;
      },
      onFrame() {},
      onLost() {},
      onError: (error) => console.error(error),
    },
  );
}
