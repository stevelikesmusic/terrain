/**
 * A page for watching very different bodies move side by side: standing, walking, turning, running, turning round and
 * stopping. It is only there in `pnpm dev`, and never part of the built game. `?body=2` shows only the second, and
 * `?calm` is with reduced motion. With `?film`, time stands still until `window.film(seconds)` is called.
 */
import type { Design } from '@terrain/shared/design/format.ts';
import { nearestValid } from '@terrain/shared/design/nearest.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { change, partsOf, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { ribbon } from '@terrain/shared/testing/examples.ts';
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import { BodyView } from '../../creature/body-view.ts';
import { boundsOf } from '../../creature/bounds.ts';
import { standing } from '../../creature/standing.ts';
import { Stroll } from '../../creature/strolling.ts';
import { openView, type ScenePart } from '../../view/view.ts';

declare global {
  interface Window {
    film?: (seconds: number) => void;
  }
}

const settings = new URLSearchParams(location.search);
const PACE = { walkMetresPerSecond: 3, runMetresPerSecond: 8 };
const TICK = 1 / 60;
/** Seconds, which way, and whether it runs. */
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
const painted = (design: Design, base: string) =>
  nearestValid(change(design, (d) => void Object.assign(d.color, { base }))).design;
const long = change(starter, (d) => {
  for (const segment of d.spine) segment.length = 210;
  for (const tail of partsOf(d, 'tail')) tail.length = 900;
});
const round = change(starter, (d) => {
  for (const segment of d.spine.slice(0, 6)) Object.assign(segment, { width: 640, length: 125 });
  for (const leg of partsOf(d, 'leg')) leg.length = 330;
});
const tall = change(starter, (d) => {
  for (const segment of d.spine) segment.width = Math.round(segment.width * 0.8);
  for (const leg of partsOf(d, 'leg')) leg.length = 950;
});
const all = [
  starter,
  painted(long, '#5fae4b'),
  painted(round, '#8e5bd0'),
  painted(tall, '#3f7fd6'),
  ribbon,
  painted(withoutParts(starter, 'leg', 'foot'), '#e8604c'),
];
const chosen = settings.get('body');
const designs = chosen === null ? all.slice(0, 5) : [all[Number(chosen) - 1] ?? starter];
const APART = 2.8;

const bodies = designs.map((design, i) => {
  const pose = standing(design);
  const { back, front, top } = boundsOf(pose.volumes);
  return {
    design,
    view: new BodyView('high'),
    stroll: new Stroll(pose, { calm: settings.has('calm') }),
    aside: (i - (designs.length - 1) / 2) * APART,
    long: front - back,
    high: top,
  };
});
let time = 0;
let place: Place = { x: 0, z: 0, heading: 0 };
const flat = () => ({ height: 0 });

/** What the course asks for at this time. It starts again when it is over. */
function askedAt(time: number) {
  let over = 0;
  const parts = COURSE.map(([seconds, heading, run]) => {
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
    place = walk(place, push, PACE, TICK);
    time += TICK;
    for (const { stroll, aside } of bodies) stroll.go(TICK, { ...place, x: place.x + aside }, flat);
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
  for (let x = -20; x < 20; x++)
    for (let z = -20; z < 20; z++) {
      const check = new Mesh(
        new PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
        (x + z) % 2 === 0 ? light : dark,
      );
      check.position.set(x * 2, 0, z * 2);
      check.receiveShadow = true;
      checks.add(check);
    }
  const sun = new DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 60 });
  sun.shadow.normalBias = 0.03;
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
      checks.position.set(Math.round(place.x / 4) * 4, 0, Math.round(place.z / 4) * 4);
      sun.target.position.set(place.x, 0, place.z);
      sun.position.set(place.x - 8, 20, place.z + 6);
    },
  };
}

const [first] = bodies;
const wide = bodies.length > 1 ? 11 : 0.4 + (first?.long ?? 1) + (first?.high ?? 1);
let angle = Number(settings.get('angle') ?? 0.9);
let height = 0.35;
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
      const across = Math.cos(height) * away;
      camera.position.set(
        place.x + Math.sin(angle) * across,
        Math.sin(height) * away + 0.4,
        place.z + Math.cos(angle) * across,
      );
      camera.lookAt(place.x, 0.5, place.z);
      return 0;
    },
    onFrame() {},
    onLost: () => location.reload(),
    onError(error) {
      throw error;
    },
  },
);
