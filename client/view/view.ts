import {
  type Camera,
  type Object3D,
  PerspectiveCamera,
  Scene,
  type WebGLBackend,
  WebGPURenderer,
} from 'three/webgpu';
import { FrameTimer } from './frames.ts';
import type { Quality, ViewSettings } from './settings.ts';

/** What every part of the scene is told before each frame. Parts keep no time or timers of their own. */
export interface Frame {
  /** Since the last frame, and never long, even after a pause. */
  seconds: number;
  /** To look at, not to move. */
  camera: Camera;
  quality: Quality;
}

/** The whole picture, before anything is drawn. */
export interface Picture {
  renderer: WebGPURenderer;
  scene: Scene;
  quality: Quality;
}

export interface ViewEvents {
  onFrame(now: number): void;
  /** The device took the graphics away. Nothing more is drawn. */
  onLost(): void;
  /** Something failed while drawing. Nothing more is drawn. */
  onError(error: unknown): void;
}

/** One part of what is on the screen, such as the ground or the creatures. */
export interface ScenePart {
  object: Object3D;
  /** Runs once, before the first frame, for what belongs to the whole picture: sky, fog, exposure and shadows. */
  setup?(picture: Picture): void | Promise<void>;
  update?(frame: Frame): void;
}

/** Screens can be sharper than anyone can see in a moving game, and each extra pixel costs time. */
const MOST_PIXELS_PER_POINT: Record<Quality, number> = { high: 2, low: 1.5 };

export interface View {
  camera: PerspectiveCamera;
  drawnWith: 'WebGPU' | 'WebGL2';
}

/** Fills the page with the game and draws it for as long as the page is open. Fails if this device cannot draw it. */
export async function openView(
  { quality, forceWebGL }: ViewSettings,
  parts: readonly ScenePart[],
  { onFrame }: ViewEvents,
): Promise<View> {
  const renderer = new WebGPURenderer({
    antialias: true,
    forceWebGL,
    powerPreference: 'high-performance',
  });
  await renderer.init();
  const canvas = renderer.domElement;

  const scene = new Scene();
  await Promise.all(
    parts.map((part) => {
      scene.add(part.object);
      return part.setup?.({ renderer, scene, quality });
    }),
  );
  const camera = new PerspectiveCamera(45, 1, 0.1, 1000);

  const fit = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, MOST_PIXELS_PER_POINT[quality]));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    // A tall screen would otherwise see only a thin slice of the world.
    camera.fov = innerWidth < innerHeight ? 65 : 45;
    camera.updateProjectionMatrix();
  };
  fit();
  addEventListener('resize', fit);
  canvas.className = 'view';
  document.body.prepend(canvas);

  const timer = new FrameTimer();
  await renderer.setAnimationLoop((now: number) => {
    const frame: Frame = { seconds: timer.secondsAt(now), camera, quality };
    for (const part of parts) part.update?.(frame);
    renderer.render(scene, camera);
    canvas.dataset.drawn = '';
    onFrame(now);
  });
  const isWebGL = (renderer.backend as WebGLBackend).isWebGLBackend === true;
  return { camera, drawnWith: isWebGL ? 'WebGL2' : 'WebGPU' };
}
