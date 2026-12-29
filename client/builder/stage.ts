import type { Volume } from '@terrain/shared/movement/trunk.ts';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
  PCFShadowMap,
  type PerspectiveCamera,
  Vector3,
} from 'three/webgpu';
import type { BodyView } from '../creature/body-view.ts';
import type { ScenePart } from '../view/view.ts';
import type { Look, Spot } from './grips.ts';
import { type Free, WHOLE, type Zoom, zoomed } from './zoom.ts';

// The small meadow that a creature stands on while it is shaped, and the camera that goes round it.

const BACKGROUND = 0xcfe8ee;
/** From its left side and a little from the front, where both its shape and its face show. */
const FIRST_TURN = 1.05;
const FIRST_TILT = 0.2;
const TILTS = { min: -0.02, max: 1.2 };
const RADIANS_PER_PIXEL = 0.008;
/** How eagerly the camera goes to where it should be, for each second. */
const CAMERA_PACE = 6;
/** The same, for looking closer with a button or a key. */
const ZOOM_PACE = 14;
/** Metres. A small creature should look small, so the camera comes no closer than for this size. */
const LEAST_SEEN = 1.1;

interface Aim {
  /** The middle of the body: how high, and how far from its rump. */
  y: number;
  z: number;
  /** How long and how high it is. */
  long: number;
  high: number;
}

export class Stage implements ScenePart {
  readonly object = new Group();
  readonly #body: BodyView;
  readonly #ground = meadow();
  readonly #sun = new DirectionalLight(0xfff3dd, 2.6);
  #turn = FIRST_TURN;
  #tilt = FIRST_TILT;
  #aim: Aim | undefined;
  #zoom = WHOLE;
  /** What the view is on its way to. */
  #zoomGoal = WHOLE;
  /** While someone pulls, the camera stays, and this end of the body does too. */
  #held: { end: 'nose' | 'rump'; at: number } | undefined;

  constructor(body: BodyView) {
    this.#body = body;
    this.#sun.castShadow = true;
    this.object.add(body.object, this.#ground, this.#sun, this.#sun.target);
    this.object.add(new HemisphereLight(0xf2f8ff, 0xd9d9b4, 2.1));
  }

  setup({ renderer, scene, quality }: Parameters<NonNullable<ScenePart['setup']>>[0]) {
    scene.background = new Color(BACKGROUND);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.#sun.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
    this.#sun.shadow.normalBias = 0.006;
    this.#sun.shadow.radius = 4;
  }

  /** Which of its sides the player sees. */
  get seen(): 'left' | 'right' {
    return Math.sin(this.#turn) >= 0 ? 'left' : 'right';
  }

  turnBy(right: number, down: number) {
    // Close by, a small turn already goes a long way on the screen.
    const each = RADIANS_PER_PIXEL / Math.max(1, this.#zoom.times);
    this.#turn -= right * each;
    const tilt = this.#tilt + down * each;
    this.#tilt = Math.max(TILTS.min, Math.min(TILTS.max, tilt));
  }

  get zoom(): Zoom {
    return this.#zoomGoal;
  }

  /** Looks closer at a spot on the screen, or from farther away: at once, or in a soft movement. */
  zoomBy(by: number, at: Spot, free: Free, { moved, isSoft }: { moved?: Spot; isSoft: boolean }) {
    this.#zoomGoal = zoomed(this.#zoomGoal, by, at, free, moved);
    if (!isSoft) this.#zoom = this.#zoomGoal;
  }

  showWhole(isSoft: boolean) {
    this.#zoomGoal = WHOLE;
    if (!isSoft) this.#zoom = WHOLE;
  }

  /** Keeps the camera still, and one end of the body in its place, until `letGo`. */
  hold(end: 'nose' | 'rump') {
    this.#held = { end, at: endAt(this.#body.volumes, end) };
    this.#zoomGoal = this.#zoom;
  }

  letGo() {
    if (this.#held && this.#aim) this.#aim.z += this.#slipped();
    this.#held = undefined;
  }

  #slipped() {
    return this.#held ? endAt(this.#body.volumes, this.#held.end) - this.#held.at : 0;
  }

  /** Puts the camera in its place for this frame. */
  aim(camera: PerspectiveCamera, free: Free, seconds: number) {
    const goal = aimAt(this.#body.volumes);
    const now = this.#aim ?? goal;
    // Someone who looks closely at a part would lose it if the camera moved to fit the rest in.
    const isStill = this.#held || this.#zoomGoal.times > 1;
    const share = isStill ? 0 : 1 - Math.exp(-CAMERA_PACE * seconds);
    const towards = (key: keyof Aim) => now[key] + (goal[key] - now[key]) * share;
    this.#aim = { y: towards('y'), z: towards('z'), long: towards('long'), high: towards('high') };
    const { y, z, long, high } = this.#aim;
    this.#body.object.position.z = -(z + this.#slipped());

    const { times, right, down } = this.#zoomNow(seconds);
    camera.setViewOffset(
      ...[innerWidth, innerHeight],
      ...[
        innerWidth / 2 - free.left - free.width / 2 - right / times,
        innerHeight / 2 - free.top - free.height / 2 - down / times,
      ],
      ...[innerWidth / times, innerHeight / times],
    );
    const size = Math.max(long, LEAST_SEEN);
    const perMetre = Math.min(
      free.width / (size * 1.25),
      free.height / (Math.max(high, 0.8) * 1.6),
    );
    const away = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360) / perMetre;
    // Its nearest end comes towards the camera as it turns, and must not get cut off.
    const from = Math.max(away, size * 0.75);
    const across = Math.cos(this.#tilt) * from;
    camera.position.set(
      Math.sin(this.#turn) * across,
      Math.max(0.05, y + Math.sin(this.#tilt) * from),
      Math.cos(this.#turn) * across,
    );
    camera.lookAt(0, y, 0);
    camera.updateMatrixWorld();

    const reach = Math.max(size, high) * 0.8;
    this.#ground.scale.setScalar(reach);
    this.#sun.position.set(reach * 0.9, reach * 2.6, reach * 0.8);
    const eye = this.#sun.shadow.camera;
    [eye.left, eye.right, eye.top, eye.bottom] = [-reach, reach, reach, -reach];
    [eye.near, eye.far] = [reach * 0.5, reach * 6];
    eye.updateProjectionMatrix();
  }

  #zoomNow(seconds: number): Zoom {
    const share = 1 - Math.exp(-ZOOM_PACE * seconds);
    const [now, goal] = [this.#zoom, this.#zoomGoal];
    const towards = (key: keyof Zoom) => now[key] + (goal[key] - now[key]) * share;
    this.#zoom = { times: towards('times'), right: towards('right'), down: towards('down') };
    return this.#zoom;
  }

  /** How places on the body look now. It stays true for this moment while the body goes on changing. */
  look(camera: PerspectiveCamera): Look {
    const view = new Matrix4().copy(camera.matrixWorldInverse);
    const lens = new Matrix4().copy(camera.projectionMatrix);
    const { z: offset } = this.#body.object.position;
    const [width, height] = [innerWidth, innerHeight];
    const spot = new Vector3();
    return ({ x, y, z }) => {
      spot.set(x, y, z + offset).applyMatrix4(view);
      const depth = -spot.z;
      spot.applyMatrix4(lens);
      return {
        x: ((spot.x + 1) / 2) * width,
        y: ((1 - spot.y) / 2) * height,
        depth,
        perMetre: ((height / 2) * (lens.elements[5] ?? 1)) / depth,
      };
    };
  }
}

function endAt(volumes: readonly Volume[], end: 'nose' | 'rump') {
  if (end === 'rump') return volumes.find(({ of }) => of === 'trunk')?.from.z ?? 0;
  return volumes.find(({ of }) => of === 'head')?.to.z ?? 0;
}

function aimAt(volumes: readonly Volume[]): Aim {
  const ends = volumes.flatMap(({ from, to, fromRadius, toRadius, tall }) => [
    { ...from, radius: fromRadius, tall },
    { ...to, radius: toRadius, tall },
  ]);
  const back = Math.min(...ends.map(({ z, radius }) => z - radius));
  const front = Math.max(...ends.map(({ z, radius }) => z + radius));
  const top = Math.max(...ends.map(({ y, radius, tall }) => y + radius * tall));
  return { y: top / 2, z: (back + front) / 2, long: front - back, high: top };
}

/** A low, round hill with some grass on it, one metre in radius, whose top is level. One mesh for all of it. */
function meadow(): Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const put = (color: number, ...corners: [number, number, number][]) => {
    const { r, g, b } = new Color(color);
    for (const corner of corners) {
      positions.push(...corner);
      colors.push(r, g, b);
    }
  };
  const profile: [radius: number, y: number, color: number][] = [
    [0, 0, 0x8cc56a],
    [0.8, 0, 0x86c065],
    [0.93, -0.012, 0x7cb75c],
    [1, -0.05, 0x6ea650],
    [0.94, -0.13, 0xb98d5e],
    [0.7, -0.24, 0xa87c50],
    [0, -0.32, 0x94693f],
  ];
  const sides = 48;
  const spot = (radius: number, y: number, side: number): [number, number, number] => {
    const angle = (side / sides) * 2 * Math.PI;
    return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
  };
  for (let ring = 0; ring < profile.length - 1; ring++) {
    const [inner, outer] = [profile[ring], profile[ring + 1]] as [
      (typeof profile)[number],
      (typeof profile)[number],
    ];
    for (let side = 0; side < sides; side++) {
      const [a, b] = [spot(inner[0], inner[1], side), spot(inner[0], inner[1], side + 1)];
      const [c, d] = [spot(outer[0], outer[1], side), spot(outer[0], outer[1], side + 1)];
      if (inner[0] > 0) put(outer[2], a, d, b);
      if (outer[0] > 0) put(outer[2], a, c, d);
      else put(outer[2], a, c, b);
    }
  }
  // Tufts near the edge, where they don't hide any feet. The same ones every time.
  const firstBlade = positions.length / 3;
  for (let i = 0; i < 46; i++) {
    const angle = i * 2.399;
    const radius = 0.7 + 0.22 * ((i * 0.618) % 1);
    const [x, z] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
    for (let blade = 0; blade < 3; blade++) {
      const lean = angle + blade * 2.1;
      const [dx, dz] = [Math.sin(lean) * 0.012, Math.cos(lean) * 0.012];
      const tip: [number, number, number] = [
        x + dx * 2,
        0.035 + 0.02 * ((i * 0.37) % 1),
        z + dz * 2,
      ];
      const [left, right]: [number, number, number][] = [
        [x + dz, -0.01, z - dx],
        [x - dz, -0.01, z + dx],
      ] as [[number, number, number], [number, number, number]];
      put(0x5f9d47, left, right, tip);
      put(0x5f9d47, right, left, tip);
    }
  }
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    .setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  // Grass takes the light as the ground does. Its own thin sides would look nearly black.
  const normals = geometry.getAttribute('normal');
  for (let i = firstBlade; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  const ground = new Mesh(
    geometry,
    new MeshStandardNodeMaterial({ vertexColors: true, roughness: 1 }),
  );
  ground.receiveShadow = true;
  return ground;
}
