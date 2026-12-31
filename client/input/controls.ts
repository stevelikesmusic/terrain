import { TouchStick } from './touch-stick.ts';
import { onWheelOrTrackpad, pinchOf, ZOOM_STEP, zoomKey } from './zoom-input.ts';

/** Where the player wants to go, as they see it. Together, right and forward are no longer than 1. */
export interface Move {
  right: number;
  forward: number;
  run: boolean;
}

/** Everything the player is asking for. It is the same whether they use keys, a mouse or their fingers. */
export interface Asked extends Move {
  /** How far to turn the view since last asked, in radians. */
  look: { right: number; up: number };
}

type Action = 'forward' | 'back' | 'left' | 'right' | 'run';

/** Keys go by where they are, not what they print, so they stay together on every keyboard. */
const KEYS = new Map<string, Action>([
  ['KeyW', 'forward'],
  ['KeyS', 'back'],
  ['KeyA', 'left'],
  ['KeyD', 'right'],
  ['ArrowUp', 'forward'],
  ['ArrowDown', 'back'],
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['ShiftLeft', 'run'],
  ['ShiftRight', 'run'],
]);

const LOOK_RADIANS_PER_PIXEL = 0.005;
/** Touches that start in this part of the screen, from the left, hold the stick. The rest look around. */
const STICK_SIDE = 0.5;

/** A finger that looks around, and where it was last. Only fingers on the side for looking can pinch. */
interface Looking {
  id: number;
  x: number;
  y: number;
  canPinch: boolean;
}

/** Listens to keys, and to the mouse and fingers on this surface, for as long as the page is open. */
export class Controls {
  readonly #surface: HTMLElement;
  readonly #stick: TouchStick;
  readonly #held = new Set<string>();
  #look = { right: 0, up: 0 };
  /** How many times closer to look since last asked. */
  #closer = 1;
  /** The pointer that holds the stick, the one that looks around, and another beside that one, which pinches. */
  #moving: number | undefined;
  #looking: Looking | undefined;
  #pinching: Looking | undefined;

  constructor(surface: HTMLElement) {
    this.#surface = surface;
    this.#stick = new TouchStick(surface);
    // Otherwise the browser takes drags for itself, to scroll, zoom or select.
    surface.style.touchAction = 'none';
    surface.style.userSelect = 'none';
    surface.style.setProperty('-webkit-user-select', 'none');
    surface.addEventListener('contextmenu', (event) => event.preventDefault());
    surface.addEventListener('pointerdown', (event) => this.#press(event));
    surface.addEventListener('pointermove', (event) => this.#drag(event));
    surface.addEventListener('pointerup', (event) => this.#release(event));
    surface.addEventListener('pointercancel', (event) => this.#release(event));

    onWheelOrTrackpad(
      (times) => {
        this.#closer *= times;
      },
      () => this.#moving !== undefined || this.#looking !== undefined,
    );
    window.addEventListener('keydown', (event) => this.#keyDown(event));
    window.addEventListener('keyup', ({ code }) => this.#held.delete(code));
    // Nobody is told when keys and fingers are lifted while something else has the screen.
    const letGoOfAll = () => {
      this.#held.clear();
      this.#letGoOfSurface();
    };
    window.addEventListener('blur', letGoOfAll);
    window.addEventListener('pagehide', letGoOfAll);
    document.addEventListener('visibilitychange', letGoOfAll);
    // After the phone is turned, the place where the thumb landed means nothing.
    new ResizeObserver(() => this.#letGoOfSurface()).observe(surface);
  }

  /** What the player asks for now. Looking is handed over once, so call this once for each frame. */
  read(): Asked {
    const look = this.#look;
    this.#look = { right: 0, up: 0 };

    const held = new Set([...this.#held].map((code) => KEYS.get(code)));
    const stick = this.#stick.move;
    const right = Number(held.has('right')) - Number(held.has('left')) + stick.right;
    const forward = Number(held.has('forward')) - Number(held.has('back')) + stick.forward;
    const size = Math.max(1, Math.hypot(right, forward));
    return {
      right: right / size,
      forward: forward / size,
      run: held.has('run') || stick.run,
      look,
    };
  }

  /** How many times closer the player asks to look. It is handed over once, too. */
  closer(): number {
    const closer = this.#closer;
    this.#closer = 1;
    return closer;
  }

  #keyDown(event: KeyboardEvent) {
    // A Mac never says that a key was let go while Command is down.
    if (event.metaKey) this.#held.clear();
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (isForTyping(event.target)) return;
    const zoom = zoomKey(event);
    if (zoom) this.#closer *= zoom === 'in' ? ZOOM_STEP : 1 / ZOOM_STEP;
    if (!KEYS.has(event.code)) return;
    event.preventDefault();
    this.#held.add(event.code);
  }

  #press({ pointerId, pointerType, clientX, clientY }: PointerEvent) {
    const { left, width } = this.#surface.getBoundingClientRect();
    const isFinger = pointerType !== 'mouse';
    const onStickSide = isFinger && clientX < left + width * STICK_SIDE;
    const finger = { id: pointerId, x: clientX, y: clientY, canPinch: isFinger && !onStickSide };
    if (onStickSide && this.#moving === undefined) {
      this.#moving = pointerId;
      this.#stick.hold(clientX, clientY);
    } else if (!this.#looking) this.#looking = finger;
    else if (!this.#pinching && this.#looking.canPinch && finger.canPinch) this.#pinching = finger;
    else return;
    // The drag goes on when it leaves the surface or the window.
    this.#surface.setPointerCapture(pointerId);
  }

  #drag({ pointerId, clientX, clientY }: PointerEvent) {
    if (pointerId === this.#moving) this.#stick.drag(clientX, clientY);
    const [looking, pinching] = [this.#looking, this.#pinching];
    const finger = [looking, pinching].find((one) => one?.id === pointerId);
    if (!looking || !finger) return;
    const before = pinching && pinchOf(looking, pinching);
    const [right, down] = [clientX - finger.x, clientY - finger.y];
    finger.x = clientX;
    finger.y = clientY;
    if (before) this.#closer *= pinchOf(looking, pinching).apart / before.apart;
    else {
      this.#look.right += right * LOOK_RADIANS_PER_PIXEL;
      this.#look.up -= down * LOOK_RADIANS_PER_PIXEL;
    }
  }

  #release({ pointerId }: PointerEvent) {
    if (pointerId === this.#pinching?.id) this.#pinching = undefined;
    if (pointerId === this.#looking?.id) {
      // The other finger of a pinch looks around from where it is.
      this.#looking = this.#pinching;
      this.#pinching = undefined;
    }
    if (pointerId !== this.#moving) return;
    this.#moving = undefined;
    this.#stick.letGo();
  }

  #letGoOfSurface() {
    this.#looking = undefined;
    this.#pinching = undefined;
    this.#moving = undefined;
    this.#stick.letGo();
  }
}

/** Keys pressed in a text box or on a slider belong to it. */
function isForTyping(target: EventTarget | null) {
  return (
    target instanceof Element &&
    target.closest('input, textarea, select, [contenteditable]') !== null
  );
}
