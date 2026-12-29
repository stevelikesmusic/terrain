import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import type { SkyLengths } from '@terrain/shared/world/sky.ts';
import {
  abs,
  dot,
  max,
  mix,
  normalize,
  normalView,
  normalWorld,
  positionLocal,
  positionViewDirection,
  pow,
  uniform,
  vec3,
} from 'three/tsl';
import {
  BackSide,
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three/webgpu';
import type { ScenePart } from '../view/view.ts';
import { chance, lightAt, starAt, type Triple } from './sky-light.ts';

/** Metres from the camera to the sun, moon and stars: beyond the whole valley, and short of what is cut off. */
const FAR = 850;
const STARS = 400;
const CLOUDS = 14;
const PUFFS = 8;
/** Clouds cross from west to east over this many metres, then come round again. */
const CLOUD_SPAN = 800;
const CLOUD_DRIFT = 2;

/** The lengths the game was built with, in case the server cannot be asked. */
const BUILT_WITH: SkyLengths = {
  dayLightSeconds: tuning.sky.dayLightSeconds.value,
  nightSeconds: tuning.sky.nightSeconds.value,
};

/** How long the server's days and nights are. */
export async function skyLengths(): Promise<SkyLengths> {
  try {
    const answer = await fetch('/sky/lengths');
    if (answer.ok) return await answer.json();
  } catch {
    // Without the server there is nobody to keep time with either.
  }
  return BUILT_WITH;
}

const paint = (color: Color, [r, g, b]: Triple) => color.setRGB(r, g, b, SRGBColorSpace);

function starField(material: MeshBasicNodeMaterial): InstancedMesh {
  const stars = new InstancedMesh(new CircleGeometry(1, 8), material, STARS);
  const one = new Object3D();
  const color = new Color();
  for (let i = 0; i < STARS; i++) {
    const { direction, size } = starAt(i);
    one.position.set(...(direction.map((part) => FAR * part) as Triple));
    // Turned to the middle, where the camera is, so that it is seen as a round point.
    one.lookAt(0, 0, 0);
    one.scale.setScalar(0.75 * size);
    one.updateMatrix();
    stars.setColorAt(i, color.setScalar(0.3 + 0.7 * chance(5000 + i)));
    stars.setMatrixAt(i, one.matrix);
  }
  return stars;
}

/** Moves each cloud to where the server's time has blown it, so that everyone sees the same ones. */
function drift(clouds: InstancedMesh, seconds: number) {
  const matrix = new Matrix4();
  const flat = new Quaternion();
  for (let c = 0; c < CLOUDS; c++) {
    const start = chance(7 * c + 1) * CLOUD_SPAN;
    const x = ((start + CLOUD_DRIFT * seconds) % CLOUD_SPAN) - CLOUD_SPAN / 2;
    const z = (chance(7 * c + 2) - 0.5) * CLOUD_SPAN;
    const y = 80 + 30 * chance(7 * c + 3);
    for (let p = 0; p < PUFFS; p++) {
      const i = c * PUFFS + p;
      // Biggest in the middle, and resting on a flat base.
      const middle = 1 - Math.abs(p - (PUFFS - 1) / 2) / PUFFS;
      const size = (8 + 10 * chance(5 * i + 4)) * (0.5 + middle);
      matrix.compose(
        new Vector3(
          x + (p - (PUFFS - 1) / 2) * 9,
          y + size * 0.4 + 9 * chance(5 * i + 5) * middle,
          z + 20 * (chance(5 * i + 6) - 0.5),
        ),
        flat,
        new Vector3(size, size * 0.9, size),
      );
      clouds.setMatrixAt(i, matrix);
    }
  }
  clouds.instanceMatrix.needsUpdate = true;
}

/** A color or a number that the graphics card is told anew for each frame. */
const skyColors = () => ({
  horizon: uniform(new Color()),
  zenith: uniform(new Color()),
  glowColor: uniform(new Color()),
  glow: uniform(0),
  sun: uniform(new Vector3()),
  cloud: uniform(new Color()),
});

/** The sky itself: the horizon's color fading up into the zenith's, and aglow around the sun. */
function dome({ horizon, zenith, glowColor, glow, sun }: ReturnType<typeof skyColors>): Mesh {
  const toward = normalize(positionLocal);
  const height = pow(max(toward.y, 0), 0.6);
  const nearSun = pow(max(dot(toward, sun), 0), 5).mul(glow);
  const material = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
  material.colorNode = mix(mix(horizon, zenith, height), glowColor, nearSun);
  const mesh = new Mesh(new SphereGeometry(900, 32, 16), material);
  // Behind everything else.
  mesh.renderOrder = -1;
  return mesh;
}

/** Round all over, fading to nothing at its edge. */
const soft = (most: number, sharpness: number) =>
  pow(abs(dot(normalView, positionViewDirection)), sharpness).mul(most);

/** Cloud that is lit on the side the sun is on, and takes the sky's color on the other. */
function cloudMaterial({ cloud, zenith, sun }: ReturnType<typeof skyColors>) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const lit = dot(normalWorld, normalize(sun.add(vec3(0, 0.7, 0))))
    .mul(0.5)
    .add(0.5);
  material.colorNode = mix(mix(cloud, zenith, 0.45), cloud, lit);
  material.opacityNode = soft(0.85, 1.6);
  return material;
}

/**
 * The sun, moon, stars and clouds, and the light they give, by the server's time unless it is held still. The color
 * of the sky at the horizon is written into `horizon`, for whatever reflects it.
 */
export function skyView(
  heldAt: number | undefined,
  lengths: SkyLengths,
  horizon: Color,
): ScenePart {
  const lamp = new DirectionalLight();
  const fill = new HemisphereLight(0xffffff, 0x6b7a4a);
  const colors = skyColors();
  /** Far hills fade into the sky. */
  const haze = new Fog(0xffffff, 90, 750);

  const disc = (radius: number, color: number) =>
    new Mesh(new IcosahedronGeometry(radius, 3), new MeshBasicNodeMaterial({ color, fog: false }));
  const sun = disc(24, 0xfff2b0);
  const moon = disc(34, 0xeef2ff);
  const halo = new MeshBasicNodeMaterial({
    color: 0x9fb4ff,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  halo.opacityNode = soft(0.35, 3);
  moon.add(new Mesh(new IcosahedronGeometry(80, 3), halo));
  const starLight = new MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, fog: false });
  const stars = starField(starLight);
  const clouds = new InstancedMesh(
    new IcosahedronGeometry(1, 2),
    cloudMaterial(colors),
    CLOUDS * PUFFS,
  );
  // Their places change, so the box they were first in says nothing about where they are.
  clouds.frustumCulled = false;

  /** What stays the same distance away wherever the camera goes. */
  const faraway = new Group().add(dome(colors), sun, moon, stars);
  const object = new Group().add(lamp, fill, faraway, clouds);

  const show = (seconds: number) => {
    const light = lightAt(seconds, lengths);
    paint(horizon, light.sky);
    haze.color.copy(horizon);
    colors.horizon.value.copy(horizon);
    paint(colors.zenith.value, light.zenith);
    paint(colors.glowColor.value, light.lampColor);
    colors.glow.value = light.glow;
    colors.sun.value.set(...light.sun);
    paint(colors.cloud.value, light.cloud);
    paint(lamp.color, light.lampColor);
    paint(fill.color, light.fillColor);
    lamp.intensity = light.lampStrength;
    fill.intensity = light.fillStrength;
    lamp.position.set(...light.lamp);
    sun.position.set(...light.sun).multiplyScalar(FAR);
    moon.position.set(...light.moon).multiplyScalar(FAR);
    starLight.opacity = light.stars;
    stars.visible = light.stars > 0;
    drift(clouds, seconds);
  };
  show(heldAt ?? 0);

  return {
    object,
    setup({ scene }) {
      scene.fog = haze;
    },
    update({ serverSeconds, camera }) {
      show(heldAt ?? serverSeconds);
      faraway.position.copy(camera.position);
    },
  };
}
