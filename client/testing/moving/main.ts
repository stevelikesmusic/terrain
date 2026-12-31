/**
 * A page for watching very different bodies move side by side: standing, walking, turning, running, turning round and
 * stopping, each at its own pace. It is only there in `pnpm dev`, and never part of the built game. `?body=2` shows only
 * the second, `?body=1,12` those two, `?slope` is on a hillside, and `?calm` is with reduced motion.
 * `?water` is in deep water, and `&height=-0.4` looks at it from below. `?ahead` keeps the camera behind them as they go
 * straight on. With `?film`, time stands still until `window.film(seconds)` is called.
 */

import { paceOf } from '@terrain/shared/biology/pace.ts';
import { swimmingOf } from '@terrain/shared/biology/swimming.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import {
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import { BodyView } from '../../creature/body-view.ts';
import { boundsOf } from '../../creature/bounds.ts';
import { loadGrain } from '../../creature/skin/skin-material.ts';
import { floorOf } from '../../creature/floor.ts';
import { standing } from '../../creature/standing.ts';
import { Stroll } from '../../creature/strolling.ts';
import { openView, type ScenePart } from '../../view/view.ts';
import { different } from './different.ts';

declare global {
  interface Window {
    film?: (seconds: number) => void;
  }
}

const settings = new URLSearchParams(location.search);
const TICK = 1 / 60;
void loadGrain('high');
/** Seconds, which way, and whether it runs. */
const AHEAD: typeof COURSE = [
  [2, undefined, false],
  [30, 0, settings.get('ahead') !== 'walk'],
];
const COURSE: [number, number | undefined, boolean][] = [
  [2, undefined, false],
  [3, 0, false],
  [2, 1.2, false],
  [2, -0.4, false],
  [2.5, 0, true],
  [1, 1.4, true],
  [1, 0, true],
  [1.5, Math.PI, false],
  [4, undefined, false],
];
const isInWater = settings.has('water');
const DEEP = 3;
const chosen = settings.get('body');
const designs =
  chosen === null
    ? different.slice(0, 5)
    : chosen.split(',').map((number) => different[Number(number) - 1] ?? starter);
const APART = 2.8;
const UP = new Vector3(0, 1, 0);
const SLANT = new Vector3(0.1, 1, -0.3).normalize();

const isSloping = settings.has('slope');
const groundAt = (x: number, z: number) => ({
  height: (isSloping ? 0.3 * z - 0.1 * x : 0) - (isInWater ? DEEP : 0),
});

const bodies = designs.map((design, i) => {
  const pose = standing(design);
  const { back, front, top } = boundsOf(pose.volumes);
  return {
    design,
    view: new BodyView('high'),
    stroll: new Stroll(pose, { calm: settings.has('calm') }),
    pace: { ...paceOf(design, tuning), ...(isInWater && { swimming: swimmingOf(design, tuning) }) },
    floor: floorOf(design, groundAt, isInWater ? () => 0 : undefined),
    place: { x: (i - (designs.length - 1) / 2) * APART, z: 0, heading: 0 } as Place,
    long: front - back,
    high: top,
  };
});
let time = 0;
/** The middle of them all, which the camera follows. */
const middle = () => {
  const mean = (of: (place: Place) => number) =>
    bodies.reduce((sum, { place }) => sum + of(place), 0) / bodies.length;
  const [x, z] = [mean((place) => place.x), mean((place) => place.z)];
  return { x, z, y: isInWater ? 0 : groundAt(x, z).height };
};

/** What the course asks for at this time. It starts again when it is over. */
function askedAt(time: number) {
  let over = 0;
  const parts = (settings.has('ahead') ? AHEAD : COURSE).map(([seconds, heading, run]) => {
    over += seconds;
    return { until: over, heading, run };
  });
  const now = time % over;
  return parts.find(({ until }) => now < until) ?? { heading: undefined, run: false };
}

function pass(seconds: number) {
  const ticks = Math.round(seconds / TICK);
  for (let i = 0; i < ticks; i++) {
    const { heading, run } = askedAt(time);
    const push =
      heading === undefined
        ? { x: 0, z: 0, run }
        : { x: Math.sin(heading), z: Math.cos(heading), run };
    time += TICK;
    for (const body of bodies) {
      body.place = walk(body.place, push, body.pace, TICK);
      body.stroll.go(TICK, body.place, body.floor);
    }
  }
  for (const { stroll, view, design } of bodies) {
    view.object.position.copy(stroll.at);
    view.object.quaternion.copy(stroll.turn);
    view.draw(design, stroll.volumes);
  }
}

function herd(): ScenePart {
  const object = new Group();
  const checks = new Group();
  const [light, dark] = [0x9dbb7d, 0x8fae70].map(
    (color) => new MeshStandardNodeMaterial({ color, roughness: 1 }),
  );
  const long = isSloping ? 1.06 : 1;
  for (let x = -20; x < 20; x++)
    for (let z = -20; z < 20; z++) {
      const check = new Mesh(
        // On a slope, a square is longer than it looks from above.
        new PlaneGeometry(2 * long, 2 * long).rotateX(-Math.PI / 2),
        (x + z) % 2 === 0 ? light : dark,
      );
      check.position.set(x * 2, groundAt(x * 2, z * 2).height, z * 2);
      if (isSloping) check.quaternion.setFromUnitVectors(UP, SLANT);
      check.receiveShadow = true;
      checks.add(check);
    }
  const sun = new DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 60 });
  sun.shadow.normalBias = 0.03;
  if (isInWater) {
    const water = new Mesh(
      new PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
      new MeshStandardNodeMaterial({
        color: 0x3f8fb0,
        roughness: 0.3,
        transparent: true,
        opacity: 0.35,
        side: DoubleSide,
        depthWrite: false,
      }),
    );
    object.add(water);
  }
  object.add(checks, sun, sun.target, new HemisphereLight(0xdcecff, 0x55643c, 2));
  object.add(...bodies.map(({ view }) => view.object));
  return {
    object,
    setup({ renderer, scene }) {
      renderer.shadowMap.enabled = true;
      scene.background = new Color(0xbfdcf2);
    },
    update() {
      // The ground goes along, in whole squares, so that it never ends.
      const { x, y, z } = middle();
      const [squareX, squareZ] = [Math.round(x / 4) * 4, Math.round(z / 4) * 4];
      checks.position.set(squareX, groundAt(squareX, squareZ).height, squareZ);
      sun.target.position.set(x, y, z);
      sun.position.set(x - 8, y + 20, z + 6);
    },
  };
}

const [first] = bodies;
const wide =
  bodies.length > 1 ? 1 + 2 * bodies.length : 0.4 + (first?.long ?? 1) + (first?.high ?? 1);
let angle = Number(settings.get('angle') ?? 0.9);
let height = Number(settings.get('height') ?? 0.35);
let away = wide;
addEventListener('pointermove', (event) => {
  if (event.buttons === 0) return;
  angle -= event.movementX * 0.005;
  height = Math.max(0.05, Math.min(1.5, height + event.movementY * 0.005));
});
addEventListener('wheel', (event) => {
  away = Math.max(2, Math.min(40, away * (1 + event.deltaY * 0.001)));
});
pass(TICK);
let waiting = 0;
if (settings.has('film')) window.film = pass;

await openView(
  { quality: 'high', forceWebGL: settings.has('webgl'), showFrameRate: false },
  [herd()],
  {
    beforeFrame(seconds, camera) {
      if (!settings.has('film')) {
        waiting += seconds;
        const ticks = Math.floor(waiting / TICK);
        waiting -= ticks * TICK;
        pass(ticks * TICK);
      }
      const { x, y, z } = middle();
      const across = Math.cos(height) * away;
      camera.position.set(
        x + Math.sin(angle) * across,
        y + Math.sin(height) * away + (isInWater ? 0 : 0.4),
        z + Math.cos(angle) * across,
      );
      camera.lookAt(x, isInWater ? y : y + 0.5, z);
      return 0;
    },
    onFrame() {},
    onLost: () => location.reload(),
    onError(error) {
      throw error;
    },
  },
);
