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
  /** The time on the server, which is the same for everyone. It is 0 without a server. */
  serverSeconds: number;
}

/** The whole picture, before anything is drawn. */
export interface Picture {
  renderer: WebGPURenderer;
  scene: Scene;
  quality: Quality;
}

export interface ViewEvents {
  /** Moves the camera and everyone in the picture, before its parts are told. Returns the time on the server. */
  beforeFrame?(seconds: number, camera: Camera): number;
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

/** WebGPU sometimes never answers. A player should not wait longer than this for nothing. */
const MOST_WEBGPU_MS = 3000;

async function startRenderer(forceWebGL: boolean): Promise<WebGPURenderer> {
  const start = (forced: boolean) => {
    const renderer = new WebGPURenderer({
      antialias: true,
      forceWebGL: forced,
      powerPreference: 'high-performance',
    });
    return { renderer, ready: renderer.init() };
  };
  const first = start(forceWebGL);
  if (forceWebGL) return first.ready.then(() => first.renderer);
  const tooLate = new Promise<'too late'>((later) =>
    setTimeout(() => later('too late'), MOST_WEBGPU_MS),
  );
  if ((await Promise.race([first.ready, tooLate])) !== 'too late') return first.renderer;
  // If it answers after all, nobody needs it any more.
  first.ready.then(
    () => first.renderer.dispose(),
    () => {},
  );
  const second = start(true);
  await second.ready;
  return second.renderer;
}

/** Fills the page with the game and draws it for as long as the page is open. Fails if this device cannot draw it. */
export async function openView(
  { quality, forceWebGL }: ViewSettings,
  parts: readonly ScenePart[],
  { beforeFrame, onFrame, onLost, onError }: ViewEvents,
): Promise<View> {
  const renderer = await startRenderer(forceWebGL);
  const canvas = renderer.domElement;
  const stop = () => void renderer.setAnimationLoop(null);
  // From here on, since getting the parts ready can take a while.
  let isLost = false;
  renderer.onDeviceLost = () => {
    isLost = true;
    stop();
    onLost();
  };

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
  const draw = (now: number) => {
    try {
      const seconds = timer.secondsAt(now);
      const serverSeconds = beforeFrame?.(seconds, camera) ?? 0;
      const frame: Frame = { seconds, camera, quality, serverSeconds };
      for (const part of parts) part.update?.(frame);
      renderer.render(scene, camera);
      canvas.dataset.drawn = '';
      onFrame(now);
    } catch (error) {
      stop();
      onError(error);
    }
  };
  if (!isLost) await renderer.setAnimationLoop(draw);
  const isWebGL = (renderer.backend as WebGLBackend).isWebGLBackend === true;
  return { camera, drawnWith: isWebGL ? 'WebGL2' : 'WebGPU' };
}
