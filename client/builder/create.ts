import { isAllowed, toAllowed } from '@terrain/shared/biology/allowance.ts';
import type { Color, Design } from '@terrain/shared/design/format.ts';
import { PARTS } from '@terrain/shared/design/limits.ts';
import { legsFromRumpToHead } from '@terrain/shared/design/rules.ts';
import { loadDesign, saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { stanceOf } from '@terrain/shared/movement/stance.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { CreatureAnswer } from '@terrain/shared/protocol/messages.ts';
import { PerspectiveCamera } from 'three/webgpu';
import { atEase } from '../creature/at-ease.ts';
import { BodyView } from '../creature/body-view.ts';
import { loadGrain } from '../creature/skin/skin-material.ts';
import { onWheelOrTrackpad, pinchOf, ZOOM_STEP, zoomKey } from '../input/zoom-input.ts';
import { forget as forgetKept, recall, remember } from '../memory.ts';
import { openAgainButton, tell } from '../ui/message.ts';
import { frameRatePanel } from '../view/frame-rate-panel.ts';
import { type Quality, viewSettings } from '../view/settings.ts';
import { openView } from '../view/view.ts';
import { AGES, type AgeName, asItIsAt } from './ages.ts';
import { dotAt, type Grip, gripAt, gripsOf, type Look, pull, type Spot } from './grips.ts';
import { openedWith, pullWithin } from './growing.ts';
import { growthBar } from './growth-bar.ts';
import { History } from './history.ts';
import { Poses } from './poses.ts';
import { settling } from '../creature/settle.ts';
import {
  addLegs,
  type HeadStyle,
  paint,
  reachAgain,
  removeLegs,
  type Stopped,
  standsOn,
  withHead,
} from './shaping.ts';
import { skinPicture } from './skin-picture.ts';
import { SKINS, wear, withoutPattern } from './skins.ts';
import { Stage } from './stage.ts';
import { CLOSEST, FARTHEST, type Free } from './zoom.ts';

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
  'as thick as its body': 'Its tail is as thick as its body there. Fatten the back first.',
  'all grown': "That's all it can grow.",
};
const NO_MORE_LEGS = "It can't grow more legs. Make something smaller first.";
const NOT_SAVED = "Terrain can't be reached. Press again in a moment.";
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

/** A pull this short was the start of a pinch, whose second finger came a little later. */
const NO_PULL_PIXELS = 12;

const find = <T extends Element>(what: string) => document.querySelector(what) as T;
const stageElement = find<HTMLElement>('.stage');
const says = find<HTMLElement>('.says');
const tools = find<HTMLElement>('.tools');
const colors = find<HTMLElement>('.colors');
const heads = find<HTMLElement>('.heads');
const ages = find<HTMLElement>('.ages');
const growth = find<HTMLElement>('.growth');
const play = find<HTMLButtonElement>('.play');
const zoomTools = find<HTMLElement>('.zoom');
const tool = (does: string) => find<HTMLButtonElement>(`[data-does=${does}]`);
const zoomTool = (does: string) => find<HTMLButtonElement>(`[data-zoom=${does}]`);

const settings = viewSettings({
  address: location.search,
  saved: recall('localStorage', QUALITY),
  touch: matchMedia('(pointer: coarse)').matches,
  development: import.meta.env.DEV,
});
void loadGrain(settings.quality);
const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pace = (usual: number) => (isCalm ? AT_ONCE : usual);

const body = new BodyView(settings.quality);
const stage = new Stage(body);
const { saved, allowance, whose } = await askServer();
// Brothers and sisters may share a device, so each has a creature of their own here.
const DESIGN = `design of ${whose}`;
/** What was saved on the server when that design was made. */
const BEGUN_FROM = `design begun from, of ${whose}`;
// Kept before there was one for each player, so nobody knows whose it is.
for (const old of ['design', 'design begun from']) forgetKept('localStorage', old);
/** What is saved on the server, as far as this page knows. */
let begunFrom = saved ? saveDesign(saved) : '';
const kept = {
  saved,
  draft: recall('localStorage', DESIGN),
  begunFrom: recall('localStorage', BEGUN_FROM),
};
const history = new History(openedWith(kept, allowance));
/** What is shown: the latest change, or a pull that isn't finished yet. */
let shown = history.now;
/** The age at which it is looked at. Only the grown creature can be shaped. */
let age: AgeName = 'grown';
let chosen = legsFromRumpToHead(shown.parts).at(-1)?.id;
let camera: PerspectiveCamera | undefined;

const poses = new Poses();
const { settle, forget } = settling((design, standing) => {
  const volumes = atEase(standing);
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

/** The player's creature, and what decides how much it may grow. Without an answer, there is nothing to do here. */
async function askServer(): Promise<CreatureAnswer> {
  const answer = await fetch('/creature').catch(() => undefined);
  if (answer?.ok) return answer.json();
  // Then the page for signing in takes the place of this one.
  if (answer?.status === 401) location.reload();
  else tell("Terrain can't be reached. Your creature is safe.", openAgainButton('Try again'));
  return new Promise(() => {});
}

/** Returns whether it already stands at its best. */
function show(design: Design, follow: number): boolean {
  forget();
  shown = design;
  const { volumes, isSettled } = poses.of(design);
  body.show(design, volumes, pace(follow));
  showGrowth(design);
  return isSettled;
}

/** Something was changed, undone or redone: shows it, keeps it on this device and lets the creature settle. */
function finish(design: Design) {
  if (age !== 'grown') closePanels();
  if (!show(design, SETTLES)) settle(design);
  remember('localStorage', DESIGN, saveDesign(design));
  remember('localStorage', BEGUN_FROM, begunFrom);
  const legs = legsFromRumpToHead(design.parts);
  if (!legs.some(({ id }) => id === chosen)) choose(legs.at(-1)?.id);
  tool('add').disabled = (legs.length + 1) * 2 > PARTS.leg.most;
  tool('remove').disabled = legs.length === 0;
  tool('undo').disabled = !history.canUndo;
  tool('redo').disabled = !history.canRedo;
  for (const swatch of colors.querySelectorAll('button'))
    swatch.setAttribute('aria-pressed', String(isWorn(swatch, design)));
  const head = design.parts.find(({ type }) => type === 'head');
  for (const button of heads.querySelectorAll('button'))
    button.setAttribute('aria-pressed', String(button.value === head?.style));
  if (legs.length > 0 && stanceOf(design).carriedBy === 'belly') say(LIES_DOWN);
}

/** Shows what the creature takes, and what a change that isn't finished yet would do to that. */
function showGrowth(now: Design) {
  const { used, taking, giving, left, isTooMuch } = growthBar(history.now, now, allowance);
  const wide = { used, taking, giving };
  for (const [name, share] of Object.entries(wide))
    find<HTMLElement>(`.growth .${name}`).style.width = `${share * 100}%`;
  find('.growth .left').textContent = `${left} left`;
  const total = allowance.growth.budget;
  const meter = find<HTMLMeterElement>('.growth meter');
  meter.max = total;
  meter.value = total - left;
  growth.classList.toggle('changing', now !== history.now);
  growth.classList.toggle('full', isTooMuch);
}

/** Starts its wobble, also when it is wobbling already. */
function wobble(what: HTMLElement | undefined) {
  what?.classList.remove('stopped');
  // Asking for its size makes the browser forget the last one.
  void what?.offsetWidth;
  what?.classList.add('stopped');
}

function change(wish: Design) {
  stopPulling();
  // Only a creature saved when more was allowed can still be too big here.
  const design = toAllowed(wish, allowance);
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
  const { grip, from, look, said, right, down } = pulling;
  const pullBy = (share: number) =>
    pull(from, grip, { right: right * share, down: down * share }, look);
  const { design, stopped } = pullWithin(from, pullBy, allowance);
  show(design, FOLLOWS);
  if (!stopped) {
    said.clear();
    return;
  }
  if (said.has(stopped)) return;
  said.add(stopped);
  say(WORDS[stopped]);
  wobble(dots.get(grip.name));
  if (stopped === 'all grown') wobble(growth);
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
  const reaching = slid ? reachAgain(shown, leg) : shown;
  const design = isAllowed(reaching, allowance) ? reaching : shown;
  history.add(design);
  finish(design);
}

// The dots

const LABELS: Record<string, string> = {
  neck: 'Stretch the front',
  rump: 'Stretch the back',
  back: 'Fatten the back',
  middle: 'Fatten the middle',
  front: 'Fatten the front',
  'head length': 'Head length',
  'head width': 'Head width',
  'tail length': 'Tail length',
  'tail width': 'Tail thickness',
};
const dots = new Map<string, HTMLButtonElement>();
let grips: Grip[] = [];

function placeDots(look: Look) {
  grips = age === 'grown' ? gripsOf(body.volumes as Volume[], stage.seen) : [];
  const legs = legsFromRumpToHead(shown.parts).map(({ id }) => id);
  const wanted = new Set(grips.map(({ name }) => name));
  for (const [name, dot] of dots)
    if (!wanted.has(name)) {
      dot.remove();
      dots.delete(name);
    }
  lightUp(look);
  for (const { name, at, leg, does, part } of grips) {
    let dot = dots.get(name);
    if (!dot) {
      dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'dot';
      dot.dataset.grip = name;
      dot.dataset.part = part;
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

/** Where the mouse is while no button is down. */
let hovering: Spot | undefined;

/** Lights up what the player is pulling, or would pull from here. Legs are lit up when they are chosen. */
function lightUp(look: Look) {
  const under = hovering && gripUnder(hovering, look);
  const focused = document.activeElement?.matches('.dot:focus-visible');
  const grip = pulling?.grip ?? under ?? (focused ? gripOf(document.activeElement) : undefined);
  body.light(grip && grip.part !== 'leg' ? grip.part : undefined);
}

const gripUnder = (spot: Spot, look: Look) =>
  age === 'grown'
    ? (dotAt(spot, grips, look) ?? gripAt(spot, body.volumes as Volume[], look))
    : undefined;

const gripOf = (target: EventTarget | null) => {
  const dot = (target as Element | null)?.closest<HTMLElement>('.dot');
  return dot ? grips.find(({ name }) => name === dot.dataset.grip) : undefined;
};

// Fingers and the mouse

/** Where every finger was last, or the mouse while its button is down. */
const fingers = new Map<number, Spot>();
/** After looking closer with two fingers, the one that is lifted last does nothing more. */
let hasPinched = false;

stageElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !camera) return;
  const { pointerId: id, clientX: x, clientY: y } = event;
  fingers.set(id, { x, y });
  stageElement.setPointerCapture(id);
  if (age === 'grown') closePanels();
  hovering = undefined;
  if (fingers.size > 1) {
    hasPinched = true;
    if (pulling && Math.hypot(pulling.right, pulling.down) < NO_PULL_PIXELS) dropPull();
    else stopPulling();
    return;
  }
  const grip = gripUnder({ x, y }, stage.look(camera));
  if (grip) startPulling(grip);
  else stopPulling();
});
stageElement.addEventListener(
  'pointermove',
  ({ pointerId, pointerType, clientX: x, clientY: y }) => {
    const last = fingers.get(pointerId);
    if (!last) {
      hovering = pointerType === 'mouse' ? { x, y } : undefined;
      return;
    }
    const before = pinchNow();
    fingers.set(pointerId, { x, y });
    const after = pinchNow();
    if (before && after) {
      const moved = { x: after.x - before.x, y: after.y - before.y };
      zoom(after.apart / before.apart, before, { moved, isSoft: false });
    } else if (pulling) pullBy(x - last.x, y - last.y);
    else if (!hasPinched) stage.turnBy(x - last.x, y - last.y);
  },
);
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
  stageElement.addEventListener(end, ({ pointerId }) => {
    if (!fingers.delete(pointerId)) return;
    if (fingers.size === 0) hasPinched = false;
    stopPulling();
  });
stageElement.addEventListener('pointerleave', () => {
  hovering = undefined;
});
stageElement.addEventListener('contextmenu', (event) => event.preventDefault());

/** The first two fingers, if there are as many. */
function pinchNow() {
  const [one, two] = [...fingers.values()];
  return one && two && pinchOf(one, two);
}

/** Puts the creature back as it was before the pull that is going on. */
function dropPull() {
  if (!pulling) return;
  shown = pulling.from;
  pulling.isNew = false;
  stopPulling();
}

// Looking closer

function zoom(by: number, at: Spot, how: { moved?: Spot; isSoft: boolean }) {
  // The creature would slip away from the finger that pulls it.
  if (pulling) return;
  stage.zoomBy(by, at, free, how);
  showZoom();
}

function zoomStep(by: number) {
  const middle = { x: free.left + free.width / 2, y: free.top + free.height / 2 };
  zoom(by, middle, { isSoft: !isCalm });
}

function showZoom() {
  const { times } = stage.zoom;
  zoomTool('in').disabled = times >= CLOSEST;
  zoomTool('out').disabled = times <= FARTHEST;
  zoomTool('whole').disabled = times === 1;
}

const ZOOMS: Record<string, () => void> = {
  in: () => zoomStep(ZOOM_STEP),
  out: () => zoomStep(1 / ZOOM_STEP),
  whole() {
    if (pulling) return;
    stage.showWhole(!isCalm);
    showZoom();
  },
};
zoomTools.addEventListener('click', ({ target }) => {
  if (age === 'grown') closePanels();
  ZOOMS[(target as Element).closest('button')?.dataset.zoom ?? '']?.();
});

onWheelOrTrackpad(
  (by, at) => zoom(by, at, { isSoft: false }),
  () => fingers.size > 0,
);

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
  if (event.key === 'Escape') closePanels();
  const looks = zoomKey(event) ?? (event.key === '0' ? 'whole' : undefined);
  if (looks && !event.ctrlKey && !event.metaKey) ZOOMS[looks]?.();
  const arrow = ARROWS[event.key];
  if (!arrow || fingers.size > 0) return;
  event.preventDefault();
  const grip = gripOf(document.activeElement);
  if (!grip) stage.turnBy(arrow.right, arrow.down);
  else {
    if (pulling?.grip.name !== grip.name) startPulling(grip);
    pullBy(arrow.right, arrow.down);
  }
});
addEventListener('keyup', ({ key }) => {
  if (key in ARROWS && fingers.size === 0) stopPulling();
});
// Nobody is told when a key or finger is lifted while something else has the screen.
addEventListener('blur', () => {
  fingers.clear();
  hasPinched = false;
  stopPulling();
});

// The buttons

function stepBack(way: 'undo' | 'redo') {
  stopPulling();
  finish(history[way]());
}

/** What opens beside the buttons, by the button that opens it. */
const PANELS: Record<string, HTMLElement> = { head: heads, color: colors, ages };

const DOES: Record<string, () => void> = {
  add() {
    const added = addLegs(history.now);
    if (!added) return;
    if (isAllowed(history.now, allowance) && !isAllowed(added.design, allowance)) {
      say(NO_MORE_LEGS);
      return;
    }
    choose(added.id);
    change(added.design);
  },
  remove() {
    if (chosen !== undefined) change(removeLegs(history.now, chosen));
  },
  head: () => openPanel('head'),
  color: () => openPanel('color'),
  ages: () => openPanel('ages'),
  undo: () => stepBack('undo'),
  redo: () => stepBack('redo'),
  restart: () => change(starter),
};
tools.addEventListener('click', ({ target }) => {
  const does = (target as Element).closest('button')?.dataset.does ?? '';
  if (!(does in PANELS)) closePanels();
  DOES[does]?.();
});

/** What some buttons would make of the creature. */
const WOULD_MAKE: Record<string, () => Design | undefined> = {
  add: () => addLegs(history.now)?.design,
  remove: () => (chosen === undefined ? undefined : removeLegs(history.now, chosen)),
  restart: () => toAllowed(starter, allowance),
};
// As with a pull, the bar shows what pressing a button will take before it is pressed.
for (const type of ['pointerover', 'focusin'])
  tools.addEventListener(type, ({ target }) => {
    if (pulling) return;
    const button = (target as Element).closest('button');
    const make = button?.disabled ? undefined : WOULD_MAKE[button?.dataset.does ?? ''];
    showGrowth(make?.() ?? history.now);
  });
for (const type of ['pointerleave', 'focusout'])
  tools.addEventListener(type, () => showGrowth(pulling ? shown : history.now));

play.addEventListener('click', async () => {
  stopPulling();
  play.disabled = true;
  const body = saveDesign(history.now);
  const answer = await fetch('/creature', { method: 'PUT', body }).catch(() => undefined);
  if (answer?.ok) {
    // This page may be shown again as it was left. The server keeps what it read, which has its properties in the usual
    // order, so the text differs from what was sent.
    const kept = loadDesign(body);
    if (kept.ok) begunFrom = saveDesign(kept.design);
    location.assign('/');
    return;
  }
  // Signed out, or the server was started again with other numbers. Opening the page again sorts out both.
  if (answer && answer.status < 500) location.reload();
  play.disabled = false;
  say(NOT_SAVED);
});
// A browser that comes back to this page shows it as it was left.
addEventListener('pageshow', () => {
  play.disabled = false;
});

function openPanel(name: string) {
  const isOpen = !PANELS[name]?.hidden;
  closePanels();
  if (!isOpen) showPanel(name, true);
}
function closePanels() {
  for (const name of Object.keys(PANELS)) showPanel(name, false);
}
function showPanel(name: string, isOpen: boolean) {
  (PANELS[name] as HTMLElement).hidden = !isOpen;
  tool(name).ariaExpanded = String(isOpen);
  if (name !== 'ages') return;
  if (!isOpen) lookAt('grown');
  free = freePart();
}

/** Shows the creature as it is at another age. Its design stays the same, and so does what the player shaped. */
function lookAt(next: AgeName) {
  for (const button of ages.querySelectorAll('button'))
    button.setAttribute('aria-pressed', String(button.value === next));
  if (next === age) return;
  stopPulling();
  age = next;
  stage.showWhole(!isCalm);
  showZoom();
  const design = history.now;
  if (next === 'grown') {
    stage.sizedAs = undefined;
    body.choose(chosen);
    if (!show(design, SETTLES)) settle(design);
    return;
  }
  forget();
  body.choose(undefined);
  stage.sizedAs = poses.of(design).volumes;
  const seen = asItIsAt(design, next);
  body.show(seen.body, seen.volumes, pace(SETTLES));
}
ages.addEventListener('click', ({ target }) => {
  const next = (target as Element).closest('button')?.value ?? '';
  if (next in AGES) lookAt(next as AgeName);
});

heads.addEventListener('click', ({ target }) => {
  const style = (target as Element).closest('button')?.value;
  if (style) change(withHead(history.now, style as HeadStyle));
});
/** One button in the panel of colors. */
function addSwatch(name: string, value: string, does: () => void) {
  const swatch = document.createElement('button');
  swatch.type = 'button';
  swatch.className = 'swatch';
  swatch.value = value;
  swatch.ariaLabel = name;
  swatch.addEventListener('click', does);
  colors.append(swatch);
  return swatch;
}
for (const [name, skin] of Object.entries(SKINS))
  addSwatch(name, name, () => change(wear(history.now, skin))).append(skinPicture(skin));
const plain = addSwatch('No pattern', 'plain', () => change(withoutPattern(history.now)));
plain.classList.add('plain');
plain.textContent = 'No pattern';
for (const [name, value] of Object.entries(COLORS))
  addSwatch(name, value, () => change(paint(history.now, value))).style.background = value;
/** Whether the creature has what this button would give it. */
function isWorn({ value }: HTMLButtonElement, { color }: Design) {
  if (value === 'plain') return color.pattern === 'plain';
  const skin: Color | undefined = value in SKINS ? SKINS[value as keyof typeof SKINS] : undefined;
  if (!skin) return value === color.base;
  return Object.entries(skin).every(([part, one]) => color[part as keyof Color] === one);
}

/** Where the creature can be seen, beside the buttons or above them. */
function freePart(): Free {
  const buttons = tools.getBoundingClientRect();
  // The style sheet puts them there by the same rule.
  const isBeside = matchMedia('(orientation: landscape)').matches;
  const top = 56;
  // The ages stay open while the player looks, so they hide nothing of the creature.
  const panel = ages.hidden ? undefined : ages.getBoundingClientRect();
  const bottom = Math.min(
    play.getBoundingClientRect().top,
    (!isBeside && panel?.top) || innerHeight,
  );
  return isBeside
    ? { left: 0, top: top / 2, width: panel?.left ?? buttons.left, height: bottom - top / 2 }
    : { left: 0, top, width: innerWidth, height: bottom - top };
}
let free = freePart();
addEventListener('resize', () => {
  free = freePart();
  // What was looked at closely is somewhere else now.
  stage.showWhole(false);
  showZoom();
});

choose(chosen);
finish(history.now);
showZoom();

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
