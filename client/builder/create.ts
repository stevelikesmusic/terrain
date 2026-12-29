import type { Design } from '@terrain/shared/design/format.ts';
import { PARTS } from '@terrain/shared/design/limits.ts';
import { legsFromRumpToHead } from '@terrain/shared/design/rules.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { stanceOf } from '@terrain/shared/movement/stance.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { PerspectiveCamera } from 'three/webgpu';
import { BodyView } from '../creature/body-view.ts';
import { recall, remember } from '../memory.ts';
import { openAgainButton, tell } from '../ui/message.ts';
import { frameRatePanel } from '../view/frame-rate-panel.ts';
import { type Quality, viewSettings } from '../view/settings.ts';
import { openView } from '../view/view.ts';
import { type Grip, gripAt, gripsOf, type Look, pull } from './grips.ts';
import { History } from './history.ts';
import { Poses } from './poses.ts';
import { settling } from './settle.ts';
import { addLegs, paint, reachAgain, removeLegs, standsOn, type Stopped } from './shaping.ts';
import { type Free, Stage } from './stage.ts';
import { starter } from './starter.ts';

const DESIGN = 'design';
const QUALITY = 'quality';

const COLORS = {
  Orange: '#f2a03d',
  Red: '#e8604c',
  Pink: '#f08bb4',
  Purple: '#8e5bd0',
  Blue: '#3f7fd6',
  'Light blue': '#5cc3e8',
  Teal: '#2aa198',
  Green: '#5fae4b',
  Lime: '#b5cf3f',
  Yellow: '#f7cf46',
  Brown: '#9a6a42',
  Gray: '#8b929c',
};

const WORDS: Record<Stopped, string> = {
  longest: "That's as long as it goes.",
  shortest: "That's as short as it goes.",
  widest: "That's as wide as it goes.",
  thinnest: "That's as thin as it goes.",
  'next to legs': 'The other legs are in the way.',
  'end of body': "That's the end of its body.",
};
const LIES_DOWN = "Its legs can't hold it up. Try moving them.";

// How eagerly a body follows, for each second: a finger nearly at once, and its best pose in a soft movement.
const FOLLOWS = 40;
const SETTLES = 9;
const AT_ONCE = 1e6;
/** How far one press of an arrow key pulls, in pixels. */
const KEY_PIXELS = 12;
const ARROWS: Record<string, { right: number; down: number }> = {
  ArrowRight: { right: KEY_PIXELS, down: 0 },
  ArrowLeft: { right: -KEY_PIXELS, down: 0 },
  ArrowDown: { right: 0, down: KEY_PIXELS },
  ArrowUp: { right: 0, down: -KEY_PIXELS },
};

const find = <T extends Element>(what: string) => document.querySelector(what) as T;
const stageElement = find<HTMLElement>('.stage');
const says = find<HTMLElement>('.says');
const tools = find<HTMLElement>('.tools');
const colors = find<HTMLElement>('.colors');
const tool = (does: string) => find<HTMLButtonElement>(`[data-does=${does}]`);

const settings = viewSettings({
  address: location.search,
  saved: recall('localStorage', QUALITY),
  touch: matchMedia('(pointer: coarse)').matches,
  development: import.meta.env.DEV,
});
const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pace = (usual: number) => (isCalm ? AT_ONCE : usual);

const body = new BodyView(settings.quality);
const stage = new Stage(body);
const history = new History(keptDesign());
/** What is shown: the latest change, or a pull that isn't finished yet. */
let shown = history.now;
let chosen = legsFromRumpToHead(shown.parts).at(-1)?.id;
let camera: PerspectiveCamera | undefined;

const poses = new Poses();
const { settle, forget } = settling((design, { volumes }) => {
  poses.settled(design, volumes);
  body.show(design, volumes, pace(SETTLES));
});

/** A pull that is going on. It always starts from the design it began with, so that pulling back undoes it. */
interface Pull {
  grip: Grip;
  from: Design;
  look: Look;
  right: number;
  down: number;
  said: Set<Stopped>;
  isNew: boolean;
}
let pulling: Pull | undefined;

function keptDesign(): Design {
  const kept = recall('localStorage', DESIGN);
  const loaded = kept === null ? undefined : loadDesign(kept);
  return loaded?.ok ? loaded.design : starter;
}

/** Returns whether it already stands at its best. */
function show(design: Design, follow: number): boolean {
  forget();
  shown = design;
  const { volumes, isSettled } = poses.of(design);
  body.show(design, volumes, pace(follow));
  return isSettled;
}

/** Something was changed, undone or redone: shows it, keeps it on this device and lets the creature settle. */
function finish(design: Design) {
  if (!show(design, SETTLES)) settle(design);
  remember('localStorage', DESIGN, saveDesign(design));
  const legs = legsFromRumpToHead(design.parts);
  if (!legs.some(({ id }) => id === chosen)) choose(legs.at(-1)?.id);
  tool('add').disabled = (legs.length + 1) * 2 > PARTS.leg.most;
  tool('remove').disabled = legs.length === 0;
  tool('undo').disabled = !history.canUndo;
  tool('redo').disabled = !history.canRedo;
  for (const swatch of colors.querySelectorAll('button'))
    swatch.setAttribute('aria-pressed', String(swatch.value === design.color.base));
  if (legs.length > 0 && stanceOf(design).carriedBy === 'belly') say(LIES_DOWN);
}

function change(design: Design) {
  stopPulling();
  history.add(design);
  finish(design);
}

function choose(id: number | undefined) {
  chosen = id;
  body.choose(id);
}

let quietAgain: ReturnType<typeof setTimeout>;
function say(words: string) {
  says.textContent = words;
  says.classList.add('shown');
  clearTimeout(quietAgain);
  quietAgain = setTimeout(() => says.classList.remove('shown'), 2500);
}

// Pulling

function startPulling(grip: Grip) {
  stopPulling();
  if (!camera) return;
  if (grip.leg !== undefined) choose(grip.leg);
  stage.hold(grip.name === 'rump' ? 'nose' : 'rump');
  const look = stage.look(camera);
  pulling = { grip, from: history.now, look, right: 0, down: 0, said: new Set(), isNew: false };
  stageElement.classList.add('holding');
}

/** Pulls as far as the finger has come. Once for each frame, however often the finger reports. */
function followFinger() {
  if (!pulling?.isNew) return;
  pulling.isNew = false;
  const { grip, from, look, said } = pulling;
  const { design, stopped } = pull(from, grip, pulling, look);
  show(design, FOLLOWS);
  if (!stopped) {
    said.clear();
    return;
  }
  if (said.has(stopped)) return;
  said.add(stopped);
  say(WORDS[stopped]);
  const dot = dots.get(grip.name);
  dot?.classList.remove('stopped');
  // Asking for its size makes the browser forget the last wobble, so that it can start again.
  void dot?.offsetWidth;
  dot?.classList.add('stopped');
}

function stopPulling() {
  if (!pulling) return;
  followFinger();
  const { grip, from } = pulling;
  pulling = undefined;
  stage.letGo();
  stageElement.classList.remove('holding');
  const { leg } = grip;
  const slid = grip.does === 'slide' && leg !== undefined && standsOn(from, leg);
  const design = slid ? reachAgain(shown, leg) : shown;
  history.add(design);
  finish(design);
}

// The dots

const LABELS: Record<string, string> = {
  nose: 'Stretch the front',
  rump: 'Stretch the back',
  back: 'Fatten the back',
  middle: 'Fatten the middle',
  front: 'Fatten the front',
};
const dots = new Map<string, HTMLButtonElement>();
let grips: Grip[] = [];

function placeDots(look: Look) {
  grips = gripsOf(body.volumes as Volume[], stage.seen);
  const legs = legsFromRumpToHead(shown.parts).map(({ id }) => id);
  const wanted = new Set(grips.map(({ name }) => name));
  for (const [name, dot] of dots)
    if (!wanted.has(name)) {
      dot.remove();
      dots.delete(name);
    }
  for (const { name, at, leg, does } of grips) {
    let dot = dots.get(name);
    if (!dot) {
      dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'dot';
      dot.dataset.grip = name;
      dots.set(name, dot);
      stageElement.append(dot);
    }
    const pair = leg === undefined ? 0 : legs.indexOf(leg) + 1;
    const label = LABELS[name] ?? `${does === 'slide' ? 'Move legs' : 'Leg length'} ${pair}`;
    if (dot.ariaLabel !== label) dot.ariaLabel = label;
    const { x, y } = look(at);
    dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    dot.classList.toggle('held', pulling?.grip.name === name);
  }
}

const gripOf = (target: EventTarget | null) => {
  const dot = (target as Element | null)?.closest<HTMLElement>('.dot');
  return dot ? grips.find(({ name }) => name === dot.dataset.grip) : undefined;
};

// Fingers and the mouse

/** The one finger that counts, and where it was last. */
let finger: { id: number; x: number; y: number } | undefined;

stageElement.addEventListener('pointerdown', (event) => {
  if (finger || event.button !== 0 || !camera) return;
  const { pointerId: id, clientX: x, clientY: y } = event;
  finger = { id, x, y };
  stageElement.setPointerCapture(id);
  closeColors();
  const grip =
    gripOf(event.target) ?? gripAt({ x, y }, body.volumes as Volume[], stage.look(camera));
  if (grip) startPulling(grip);
  else stopPulling();
});
stageElement.addEventListener('pointermove', ({ pointerId, clientX: x, clientY: y }) => {
  if (finger?.id !== pointerId) return;
  const [right, down] = [x - finger.x, y - finger.y];
  finger = { id: pointerId, x, y };
  if (pulling) pullBy(right, down);
  else stage.turnBy(right, down);
});
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
  stageElement.addEventListener(end, ({ pointerId }) => {
    if (finger?.id !== pointerId) return;
    finger = undefined;
    stopPulling();
  });
stageElement.addEventListener('contextmenu', (event) => event.preventDefault());

function pullBy(right: number, down: number) {
  if (!pulling) return;
  pulling.right += right;
  pulling.down += down;
  pulling.isNew = true;
}

// Keys

addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
    event.preventDefault();
    const again = event.shiftKey || event.key.toLowerCase() === 'y';
    stepBack(again ? 'redo' : 'undo');
    return;
  }
  if (event.key === 'Escape') closeColors();
  const arrow = ARROWS[event.key];
  if (!arrow || finger) return;
  event.preventDefault();
  const grip = gripOf(document.activeElement);
  if (!grip) stage.turnBy(arrow.right, arrow.down);
  else {
    if (pulling?.grip.name !== grip.name) startPulling(grip);
    pullBy(arrow.right, arrow.down);
  }
});
addEventListener('keyup', ({ key }) => {
  if (key in ARROWS && !finger) stopPulling();
});
// Nobody is told when a key or finger is lifted while something else has the screen.
addEventListener('blur', () => {
  finger = undefined;
  stopPulling();
});

// The buttons

function stepBack(way: 'undo' | 'redo') {
  stopPulling();
  finish(history[way]());
}

const DOES: Record<string, () => void> = {
  add() {
    const added = addLegs(history.now);
    if (!added) return;
    choose(added.id);
    change(added.design);
  },
  remove() {
    if (chosen !== undefined) change(removeLegs(history.now, chosen));
  },
  color() {
    colors.hidden = !colors.hidden;
    tool('color').ariaExpanded = String(!colors.hidden);
  },
  undo: () => stepBack('undo'),
  redo: () => stepBack('redo'),
  restart: () => change(starter),
};
tools.addEventListener('click', ({ target }) => {
  const does = (target as Element).closest('button')?.dataset.does ?? '';
  if (does !== 'color') closeColors();
  DOES[does]?.();
});

function closeColors() {
  colors.hidden = true;
  tool('color').ariaExpanded = 'false';
}
for (const [name, value] of Object.entries(COLORS)) {
  const swatch = document.createElement('button');
  swatch.type = 'button';
  swatch.className = 'swatch';
  swatch.value = value;
  swatch.ariaLabel = name;
  swatch.style.background = value;
  swatch.addEventListener('click', () => change(paint(history.now, value)));
  colors.append(swatch);
}

/** Where the creature can be seen, beside the buttons or above them. */
function freePart(): Free {
  const buttons = tools.getBoundingClientRect();
  // The style sheet puts them there by the same rule.
  const isBeside = matchMedia('(orientation: landscape)').matches;
  const top = 56;
  return isBeside
    ? { left: 0, top: top / 2, width: buttons.left, height: innerHeight - top / 2 }
    : { left: 0, top, width: innerWidth, height: buttons.top - top };
}
let free = freePart();
addEventListener('resize', () => {
  free = freePart();
});

choose(chosen);
finish(history.now);

let showFrame = (_now: number) => {};
try {
  const { drawnWith } = await openView(settings, [stage], {
    beforeFrame(seconds, seen) {
      if (!(seen instanceof PerspectiveCamera)) return 0;
      camera = seen;
      followFinger();
      body.update(seconds);
      stage.aim(seen, free, seconds);
      placeDots(stage.look(seen));
      return 0;
    },
    onFrame: (now) => showFrame(now),
    onLost: askToOpenAgain,
    onError(error) {
      console.error(error);
      askToOpenAgain();
    },
  });
  if (settings.showFrameRate) {
    const panel = frameRatePanel(settings.quality, (quality: Quality) => {
      remember('localStorage', QUALITY, quality);
      location.reload();
    });
    showFrame = (now) => panel(now, drawnWith);
  }
} catch (error) {
  console.error(error);
  tell('This device cannot draw Terrain. Try another browser or device.');
}

function askToOpenAgain() {
  tell('The picture stopped. Your creature is safe.', openAgainButton('Open it again'));
}
