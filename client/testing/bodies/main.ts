/** A page for looking at how many bodies walk. It is only there in `pnpm dev`, and never part of the built game. */
import type { Design } from '@terrain/shared/design/format.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { crowdedLegs, randomDesign } from '@terrain/shared/testing/random-designs.ts';
import {
  BoxGeometry,
  type Camera,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import { Controls } from '../../input/controls.ts';
import { pushFrom } from '../../input/push.ts';
import { openView, type ScenePart } from '../../view/view.ts';
import { SPEEDS, START, some, type Walker, walker } from './pick.ts';
import { type StickBody, stickBody } from './stick-body.ts';

const address = new URLSearchParams(location.search);
const seed = Number(address.get('seed') ?? 1);

const COLUMNS = 6;
/** Metres from one body to the next, and from one row to the next. */
const APART = { x: 3.8, z: 5.5 };
const GROUPS = [
  { name: 'Our three examples', color: '#1d4ed8', most: 3 },
  { name: 'Ordinary bodies, legs clear', color: '#166534', most: 9 },
  { name: 'Close legs, legs clear', color: '#166534', most: 6 },
  { name: 'Close legs that cost over half its speed', color: '#92400e', most: 4 },
  { name: 'UNFINISHED: legs touch while walking', color: '#b91c1c', most: 8 },
] as const;

const page = document.createElement('div');
page.innerHTML = `
<style>
  .panel { position: fixed; top: 12px; left: 12px; width: 300px; max-height: calc(100vh - 48px); overflow: auto;
    padding: 12px 14px; border-radius: 10px; background: #fffffff0; color: #1b1b1b; font-size: 14px; line-height: 1.4 }
  .panel h1 { font-size: 17px; margin: 0 0 6px } .panel h2 { font-size: 14px; margin: 12px 0 4px }
  .panel p, .panel ul { margin: 4px 0; padding-left: 0 } .panel li { margin-left: 18px }
  .panel button { font: inherit; padding: 6px 10px; margin: 2px 2px 2px 0; border: 1px solid #888; border-radius: 6px; background: #fff; cursor: pointer }
  .panel button[aria-pressed=true] { background: #1d4ed8; border-color: #1d4ed8; color: #fff }
  .label { position: fixed; transform: translate(-50%, 0); padding: 2px 6px; border-radius: 5px; background: #ffffffd9;
    color: #1b1b1b; font-size: 12px; text-align: center; white-space: pre; pointer-events: none }
  .group { color: #fff; font-weight: 600; font-size: 14px }
</style>
<div class="surface"></div>
<div class="labels"></div>
<section class="panel">
  <h1>How bodies walk</h1>
  <p class="busy">Getting the bodies ready, about half a minute…</p>
  <p>A: random ordinary bodies. B: random bodies with legs close together.</p>
  <h2>Look at</h2><div class="views"></div>
  <h2>Speed of the rows</h2><div class="speeds"></div>
  <h2>Moving around</h2>
  <p>Rows: drag to look around, scroll to get closer.</p>
  <p>Steering: arrow keys or WASD, and Shift to run. Drag to look around.</p>
  <h2>Not finished yet</h2>
  <ul>
    <li>Legs still touch in the red group. A leg turns red while it touches something.</li>
    <li>In tight turns and turning on the spot, more legs touch, in the other groups too.</li>
    <li>Creatures without legs, or lying down, only slide for now.</li>
    <li>No hip sway, foot roll or skin yet. The ground is flat.</li>
    <li>Speeds are the most each body could run, not the speeds of the game.</li>
  </ul>
</section>`;
document.body.append(page);
const find = (name: string) => page.querySelector(name) as HTMLElement;
const controls = new Controls(find('.surface'));

interface Shown {
  walker: Walker;
  body: StickBody;
  /** Where it stands in the rows. */
  spot: { x: number; z: number };
  belt: Group;
  label: HTMLElement;
  name: string;
  at: Place;
}
const shown: Shown[] = [];
const scene = new Group();
const rows = new Group();
const field = new Group();
field.visible = false;
scene.add(rows, field);

/** The body that is steered, or nothing while the rows are shown. */
let steered: Shown | undefined;
let share = SPEEDS.walk;

function addGround() {
  const ground = new Mesh(
    new PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new MeshStandardNodeMaterial({ color: 0x8fae70, roughness: 1 }),
  );
  ground.receiveShadow = true;
  const grid = new GridHelper(400, 400, 0x54703c, 0x7c9a5e);
  grid.position.y = 0.003;
  field.add(grid);
  scene.add(ground, new HemisphereLight(0xdcecff, 0x55643c, 2));
}
const sun = new DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, far: 80 });
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
addGround();

const STRIPE = 0.5;
const [dark, light] = [0x7a8f66, 0xa9bd8f].map(
  (color) => new MeshStandardNodeMaterial({ color, roughness: 1 }),
);
/** The ground that goes by under a body in the rows, so that it can walk without leaving. */
function belt() {
  const group = new Group();
  for (let i = -4; i <= 4; i++) {
    const stripe = new Mesh(new BoxGeometry(2, 0.004, STRIPE), i % 2 === 0 ? dark : light);
    stripe.position.z = i * STRIPE;
    stripe.receiveShadow = true;
    group.add(stripe);
  }
  return group;
}
/** Nearly side on, so that legs are easy to see. */
const FACING = Math.PI / 2 - 0.5;

function label(text: string, color?: string) {
  const element = document.createElement('div');
  element.className = color ? 'label group' : 'label';
  element.textContent = text;
  if (color) element.style.background = color;
  find('.labels').append(element);
  return element;
}

const counts = GROUPS.map(() => 0);
const headings: { element: HTMLElement; spot: Vector3 }[] = [];
let used = 0;
const firstRow = GROUPS.map(({ most }) => {
  const row = used;
  used += Math.ceil(most / COLUMNS);
  return row;
});
GROUPS.forEach(({ name, color, most }, g) => {
  // To the right of the last body in its first row.
  const across = Math.min(most, COLUMNS) - (COLUMNS - 1) / 2;
  const spot = new Vector3(across * APART.x, 0.1, -(firstRow[g] as number) * APART.z);
  headings.push({ element: label(name, color), spot });
});

function show(one: Walker, group: number, name: string) {
  const { most } = GROUPS[group] as (typeof GROUPS)[number];
  const place = counts[group] as number;
  if (place >= most) return;
  counts[group] = place + 1;
  const spot = {
    x: ((place % COLUMNS) - (COLUMNS - 1) / 2) * APART.x,
    z: -((firstRow[group] as number) + Math.floor(place / COLUMNS)) * APART.z,
  };
  const body = stickBody(one.walking.body(), one.design);
  const holder = new Group();
  holder.position.set(spot.x, 0, spot.z);
  holder.rotation.y = FACING;
  const ground = belt();
  holder.add(ground);
  rows.add(holder);
  scene.add(body.object);
  body.object.position.set(spot.x, 0, spot.z);
  body.object.rotation.y = FACING;
  const text = [name, ...one.notes].join('\n');
  shown.push({ walker: one, body, spot, belt: ground, label: label(text), name, at: START });
}

const button = (into: string, text: string, press: () => void) => {
  const made = document.createElement('button');
  made.textContent = text;
  made.addEventListener('click', () => {
    for (const other of find(into).children) other.setAttribute('aria-pressed', 'false');
    made.setAttribute('aria-pressed', 'true');
    made.blur();
    press();
  });
  find(into).append(made);
  return made;
};

let angle = 0;
let height = 0.6;
let away = 31;
function steer(one: Shown | undefined) {
  steered = one;
  rows.visible = !one;
  field.visible = !!one;
  for (const other of shown) {
    other.body.object.visible = !one || other === one;
    other.body.object.position.set(other.spot.x, 0, other.spot.z);
    other.body.object.rotation.y = FACING;
    other.at = START;
    other.walker.walking.move(START, 1);
  }
  angle = one ? Math.PI : 0;
  height = one ? 0.4 : 0.6;
  away = one ? 4.5 : 31;
  for (const element of find('.labels').children) (element as HTMLElement).hidden = !!one;
}
button('.views', 'All rows', () => steer(undefined)).setAttribute('aria-pressed', 'true');
for (const [name, value] of Object.entries(SPEEDS))
  button(
    '.speeds',
    { stand: 'Stand', slow: 'Slow', walk: 'Walk', run: 'Run' }[name] ?? name,
    () => {
      share = value;
    },
  ).setAttribute('aria-pressed', String(name === 'walk'));

addEventListener(
  'wheel',
  (event) => {
    if ((event.target as Element).closest('.panel')) return;
    away = Math.max(2, Math.min(60, away * (1 + event.deltaY * 0.001)));
  },
  { passive: true },
);

/** A half turn takes about this long, so any creature turns right round in about a second. */
const RADIANS_PER_SECOND = 2 * Math.PI;
/** A creature gets up to speed, and stops, in about this long. */
const SECONDS_TO_SPEED = 0.15;
let pace = 0;
function goSteered(
  one: Shown,
  seconds: number,
  asked: { right: number; forward: number; run: boolean },
) {
  const push = pushFrom(asked, angle - Math.PI);
  const size = Math.hypot(push.x, push.z);
  // Without legs that reach, it slides along.
  const full = one.walker.full || 1;
  const wish = size * full * (asked.run ? SPEEDS.run : SPEEDS.walk);
  let { heading } = one.at;
  let facing = 1;
  if (size > 0) {
    const wanted = Math.atan2(push.x, push.z);
    const turn = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
    const most = RADIANS_PER_SECOND * seconds;
    heading += Math.max(-most, Math.min(most, turn));
    // It goes the way it faces, so it slows down for sharp turns.
    facing = Math.max(0, Math.cos(turn));
  }
  pace += (wish * facing - pace) * (1 - Math.exp(-seconds / SECONDS_TO_SPEED));
  one.at = {
    x: one.at.x + Math.sin(heading) * pace * seconds,
    z: one.at.z + Math.cos(heading) * pace * seconds,
    heading,
  };
}

const toScreen = new Vector3();
function placeLabel(element: HTMLElement, x: number, y: number, z: number, camera: Camera) {
  toScreen.set(x, y, z).project(camera);
  const isSeen = toScreen.z < 1 && Math.abs(toScreen.x) < 1.1 && Math.abs(toScreen.y) < 1.1;
  element.style.display = isSeen ? '' : 'none';
  element.style.left = `${(toScreen.x * 0.5 + 0.5) * innerWidth}px`;
  element.style.top = `${(0.5 - toScreen.y * 0.5) * innerHeight}px`;
}

let turn = 0;
const part: ScenePart = {
  object: scene,
  setup({ renderer, scene: whole }) {
    renderer.shadowMap.enabled = true;
    whole.background = new Color(0xbfdcf2);
  },
  update({ camera }) {
    for (const [i, one] of shown.entries()) {
      if (steered && one !== steered) continue;
      const body = one.walker.walking.body();
      one.body.pose(body);
      // Finding touches takes longer than walking, so a few bodies take turns.
      if (one === steered || i % 8 === turn % 8) one.body.mark(body);
      if (steered) {
        one.body.object.position.set(one.at.x, 0, one.at.z);
        one.body.object.rotation.y = one.at.heading;
        continue;
      }
      one.belt.position.z = -(one.at.z % (2 * STRIPE));
      placeLabel(one.label, one.spot.x, 0, one.spot.z + 1.5, camera);
    }
    turn += 1;
    if (!steered)
      for (const { element, spot } of headings) placeLabel(element, spot.x, spot.y, spot.z, camera);
  },
};

await openView(
  { quality: 'high', forceWebGL: address.has('webgl'), showFrameRate: address.has('fps') },
  [part],
  {
    beforeFrame(seconds, looking) {
      const asked = controls.read();
      angle -= asked.look.right;
      height = Math.max(0.05, Math.min(1.5, height - asked.look.up));
      const middle = steered ? steered.at : { x: -1, z: -11.5 };
      if (steered) goSteered(steered, seconds, asked);
      for (const one of shown) {
        if (steered && one !== steered) continue;
        if (!steered) one.at = { ...START, z: one.at.z + one.walker.full * share * seconds };
        one.walker.walking.move(one.at, seconds);
      }
      const across = Math.cos(height) * away;
      const { x, z } = steered ? steered.at : middle;
      looking.position.set(
        x + Math.sin(angle) * across,
        Math.sin(height) * away + 0.6,
        z + Math.cos(angle) * across,
      );
      looking.lookAt(x, 0.6, z);
      sun.position.set(x - 10, 26, z + 8);
      sun.target.position.set(x, 0, z);
      return 0;
    },
    onFrame() {},
    onLost: () => location.reload(),
    onError(error) {
      throw error;
    },
  },
);

/** Lets the page draw between one body and the next. */
const breathe = () => new Promise((done) => setTimeout(done));

for (const [name, design] of [
  ['Strider', strider],
  ['Trundler', trundler],
  ['Ribbon', ribbon],
] as const) {
  show(walker(design, tuning), 0, name);
  const one = shown.at(-1) as Shown;
  button('.views', `Steer ${name}`, () => steer(one));
  await breathe();
}
const isFull = (group: number) => (counts[group] as number) >= (GROUPS[group]?.most ?? 0);
async function fill(designs: Design[], letter: string, group: number) {
  for (const [i, design] of designs.entries()) {
    const one = walker(design, tuning);
    const goesTo = one.touches ? 4 : one.slowed ? 3 : group;
    if (goesTo !== 4 || !isFull(4)) show(one, goesTo, `${letter}${i + 1}`);
    await breathe();
    if (isFull(group) && (letter === 'A' || (isFull(3) && isFull(4)))) return;
  }
}
await fill(await some(randomDesign, 40, seed), 'A', 1);
await fill(await some(crowdedLegs, 80, seed), 'B', 2);
for (const name of ['A', 'B']) {
  const one = shown.find(
    (other) => other.name.startsWith(name) && !other.walker.touches && other.walker.full > 0,
  );
  if (one) button('.views', `Steer ${one.name}`, () => steer(one));
}
find('.busy').textContent = `${shown.length} bodies. For others, add ?seed=2 to the address.`;
