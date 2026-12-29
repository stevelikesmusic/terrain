import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import type { SkyLengths } from '@terrain/shared/world/sky.ts';
import {
  BufferAttribute,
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
  Quaternion,
  SRGBColorSpace,
  TetrahedronGeometry,
  Vector3,
} from 'three/webgpu';
import type { ScenePart } from '../view/view.ts';
import counts from './plant-counts.json' with { type: 'json' };
import { chance, lightAt, starAt, type Triple } from './sky-light.ts';

/** Metres from the camera to the sun, moon and stars: beyond the whole valley, and short of what is cut off. */
const FAR = 850;
const STARS = 400;
const CLOUDS = 14;
const PUFFS = 6;
/** Clouds cross from west to east over this many metres, then come round again. */
const CLOUD_SPAN = 800;
const CLOUD_DRIFT = 2;

/** Until the server says otherwise. */
const BUILT_WITH: SkyLengths = {
  dayLightSeconds: tuning.sky.dayLightSeconds.value,
  nightSeconds: tuning.sky.nightSeconds.value,
};

const paint = (color: Color, [r, g, b]: Triple) => color.setRGB(r, g, b, SRGBColorSpace);

function starField(material: MeshBasicNodeMaterial): InstancedMesh {
  const stars = new InstancedMesh(new TetrahedronGeometry(1), material, STARS);
  const matrix = new Matrix4();
  for (let i = 0; i < STARS; i++) {
    const { direction, size } = starAt(i);
    matrix.makeScale(size, size, size);
    matrix.setPosition(...(direction.map((part) => FAR * part) as Triple));
    stars.setMatrixAt(i, matrix);
  }
  return stars;
}

/** A puff of cloud, whiter on top than underneath, so that it looks round without any light on it. */
function puff(): IcosahedronGeometry {
  const geometry = new IcosahedronGeometry(1, 1);
  const points = geometry.getAttribute('position');
  const shade = Array.from({ length: points.count }, (_, i) => 0.78 + 0.22 * points.getY(i));
  return geometry.setAttribute(
    'color',
    new BufferAttribute(new Float32Array(shade.flatMap((s) => [s, s, s])), 3),
  );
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
      const size = 9 + 9 * chance(5 * i + 4);
      matrix.compose(
        new Vector3(
          x + (p - PUFFS / 2) * 11,
          y + 4 * chance(5 * i + 5),
          z + 14 * chance(5 * i + 6),
        ),
        flat,
        new Vector3(size * 1.6, size * 0.6, size),
      );
      clouds.setMatrixAt(i, matrix);
    }
  }
  clouds.instanceMatrix.needsUpdate = true;
}

/** The sun, moon, stars and clouds, and the light they give, by the server's time unless it is held still. */
export function skyView(heldAt: number | undefined, told: () => SkyLengths | undefined): ScenePart {
  const lamp = new DirectionalLight();
  const fill = new HemisphereLight(0xffffff, 0x6b7a4a);
  const background = new Color();
  /** Far things fade into the sky. */
  const haze = new Fog(0xffffff);

  const disc = (radius: number, color: number) =>
    new Mesh(new IcosahedronGeometry(radius, 2), new MeshBasicNodeMaterial({ color, fog: false }));
  const sun = disc(24, 0xfff2b0);
  const moon = disc(16, 0xdfe6f5);
  const starLight = new MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, fog: false });
  const stars = starField(starLight);
  const cloudColor = new MeshBasicNodeMaterial({ vertexColors: true, fog: false });
  const clouds = new InstancedMesh(puff(), cloudColor, CLOUDS * PUFFS);
  // Their places change, so the box they were first in says nothing about where they are.
  clouds.frustumCulled = false;

  /** What stays the same distance away wherever the camera goes. */
  const faraway = new Group().add(sun, moon, stars);
  const object = new Group().add(lamp, fill, faraway, clouds);

  const show = (seconds: number, lengths: SkyLengths) => {
    const light = lightAt(seconds, lengths);
    paint(background, light.sky);
    haze.color.copy(background);
    paint(cloudColor.color, light.cloud);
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
  /** Plain daylight, until the time is known. */
  const midday = BUILT_WITH.dayLightSeconds / 2;
  show(heldAt ?? midday, BUILT_WITH);

  return {
    object,
    setup({ scene, quality }) {
      haze.near = counts[quality].haze.from;
      haze.far = counts[quality].haze.to;
      scene.fog = haze;
      scene.background = background;
    },
    update({ serverSeconds, camera }) {
      const lengths = told();
      show(heldAt ?? (lengths ? serverSeconds : midday), lengths ?? BUILT_WITH);
      faraway.position.copy(camera.position);
    },
  };
}
