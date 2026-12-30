import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import type { SkyLengths } from '@terrain/shared/world/sky.ts';
import {
  BufferAttribute,
  type Camera,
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
  PCFShadowMap,
  Quaternion,
  SRGBColorSpace,
  TetrahedronGeometry,
  Vector3,
} from 'three/webgpu';
import type { ScenePart } from '../view/view.ts';
import counts from './plant-counts.json' with { type: 'json' };
import { makeHaze } from './haze.ts';
import { SHADOWS_ONLY, shadowCentre } from './shadow-place.ts';
import { shine } from './shine.ts';
import { chance, lightAt, starAt, type Triple } from './sky-light.ts';
import { vividly } from './vivid-light.ts';
import { waterAir } from './water-air.ts';
import { sunken } from './water-light.ts';
import water from './water.json' with { type: 'json' };

/** Metres from the camera to the sun, moon and stars: beyond the whole valley, and short of what is cut off. */
const FAR = 850;
/** Metres up the light's way that shadows are drawn from, so that the tallest trees on a slope are below it. */
const SHADOW_FROM = 90;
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
export function skyView(
  heldAt: number | undefined,
  told: () => SkyLengths | undefined,
  /** How far under water the camera is, if it is. */
  depthAt: (place: { x: number; y: number; z: number }) => number | undefined,
): ScenePart {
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

  /** How far from its middle the sharp shadows reach, on High only. */
  let shadowed: number | undefined;
  const toLight = new Vector3(0, 1, 0);
  const ahead = new Vector3();
  /** The lamp shines the same way wherever it is, so it is kept near what its shadows are drawn of. */
  const followWith = (camera: Camera, metres: number) => {
    camera.getWorldDirection(ahead).setY(0).normalize();
    const focus = ahead.multiplyScalar(metres * 0.6).add(camera.position);
    const texel = (2 * metres) / counts.high.shadows.pixels;
    const centre = shadowCentre(focus, toLight, texel);
    lamp.target.position.set(centre.x, centre.y, centre.z);
    lamp.position.copy(toLight).multiplyScalar(SHADOW_FROM).add(lamp.target.position);
  };

  let page: HTMLElement | undefined;

  /** High's own air, which Low does without. */
  let air: ReturnType<typeof makeHaze> | undefined;

  /** What stays the same distance away wherever the camera goes. */
  const faraway = new Group().add(sun, moon, stars);
  const object = new Group().add(lamp, lamp.target, fill, faraway, clouds);

  const show = (seconds: number, lengths: SkyLengths, depth?: number) => {
    const plain = lightAt(seconds, lengths);
    const open = air ? vividly(plain) : plain;
    const under = depth === undefined ? undefined : sunken(open, depth);
    const light = under?.light ?? open;
    waterAir.under.value = under ? 1 : 0;
    // The surface is as bright as the light at it, however deep the eye is.
    if (under)
      paint(waterAir.surface.value, sunken(open, 0).water).multiplyScalar(water.underside.brighter);
    // Nothing in the sky is seen through the water.
    faraway.visible = clouds.visible = !under;
    haze.near = under ? 0 : counts.low.haze.from;
    haze.far = under ? water.seesMetres : counts.low.haze.to;
    paint(background, light.sky);
    haze.color.copy(background);
    paint(cloudColor.color, light.cloud);
    paint(lamp.color, light.lampColor);
    paint(fill.color, light.fillColor);
    lamp.intensity = light.lampStrength;
    fill.intensity = light.fillStrength;
    toLight.set(...light.lamp).normalize();
    lamp.position.set(...light.lamp);
    if (air) {
      // The glow toward the sun goes with its strength, and is gone at night.
      const glows = under ? 0 : (lamp.intensity / 3) * (1 - light.stars);
      air.show(background, lamp.color, toLight, glows);
      shine.toLight.value.copy(toLight);
      shine.through.value
        .copy(lamp.color)
        .multiplyScalar(counts.high.light.throughLeaves * lamp.intensity * (1 - light.stars));
    }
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
    setup({ scene, renderer, quality }) {
      page = renderer.domElement;
      if (quality === 'high') {
        const { metres, pixels, softness } = counts.high.shadows;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = PCFShadowMap;
        lamp.castShadow = true;
        const { camera, mapSize } = lamp.shadow;
        Object.assign(camera, { left: -metres, right: metres, top: metres, bottom: -metres });
        Object.assign(camera, { near: 1, far: SHADOW_FROM * 2 });
        camera.updateProjectionMatrix();
        // What only casts shadows is on a layer the eye does not see.
        camera.layers.enable(SHADOWS_ONLY);
        mapSize.set(pixels, pixels);
        lamp.shadow.bias = -0.0005;
        lamp.shadow.normalBias = 0.05;
        lamp.shadow.radius = softness;
        shadowed = metres;
      }
      scene.background = background;
      if (quality === 'high') {
        air = makeHaze();
        scene.fogNode = air.fogNode;
        scene.backgroundNode = air.background;
      } else {
        scene.fog = haze;
      }
    },
    update({ serverSeconds, camera }) {
      const lengths = told();
      const depth = depthAt(camera.position);
      show(heldAt ?? (lengths ? serverSeconds : midday), lengths ?? BUILT_WITH, depth);
      // Says on the page where the eye is, for what looks at it from outside.
      if (page) page.dataset.underwater = String(depth !== undefined);
      faraway.position.copy(camera.position);
      if (shadowed) followWith(camera, shadowed);
    },
  };
}
