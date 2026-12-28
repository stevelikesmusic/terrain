import type { Move } from './controls.ts';

const RADIUS = 56;
const KNOB_RADIUS = 26;
/** A thumb resting on the stick is never perfectly still, so the smallest pushes do nothing. */
const LEAST_PUSH = 0.2;
/** Pushing to the edge runs. Slowing down takes a clear move back, so a shaky thumb does not flicker between them. */
const RUN_FROM = 0.95;
const WALK_BELOW = 0.75;
/** Near the edge of the screen a shorter push is a full one, but never shorter than this. */
const LEAST_REACH = 24;
const STILL: Move = { right: 0, forward: 0, run: false };

const within = (least: number, value: number, most: number) =>
  Math.max(least, Math.min(most, value));
const reach = (room: number) => within(LEAST_REACH, room, RADIUS);

const circle = (radius: number) =>
  `position:absolute;box-sizing:border-box;border-radius:50%;width:${radius * 2}px;height:${radius * 2}px;`;

/** The stick a thumb moves with. It waits in the corner, and jumps to wherever the thumb lands. */
export class TouchStick {
  readonly #surface: HTMLElement;
  readonly #ring = document.createElement('div');
  readonly #knob = document.createElement('div');
  #held:
    | {
        x: number;
        y: number;
        /** How far the thumb can go each way before it leaves the screen. */
        room: { left: number; right: number; up: number; down: number };
        ringX: number;
        ringY: number;
      }
    | undefined;
  #move = STILL;

  constructor(surface: HTMLElement) {
    this.#surface = surface;
    this.#ring.append(this.#knob);
    this.#ring.setAttribute('aria-hidden', 'true');
    this.#ring.hidden = !matchMedia('(any-pointer: coarse)').matches;
    surface.append(this.#ring);
    this.#draw();
  }

  get move(): Move {
    return this.#move;
  }

  /** The thumb has landed. Landing never moves anyone: only pushing from there does. */
  hold(x: number, y: number) {
    const { left, right, top, bottom } = this.#surface.getBoundingClientRect();
    this.#held = {
      x,
      y,
      room: { left: x - left, right: right - x, up: y - top, down: bottom - y },
      // The whole ring is drawn on the screen, even when the thumb is at the edge.
      ringX: within(RADIUS, x - left, right - left - RADIUS),
      ringY: within(RADIUS, y - top, bottom - top - RADIUS),
    };
    this.#ring.hidden = false;
    this.drag(x, y);
  }

  drag(x: number, y: number) {
    if (!this.#held) return;
    const { room } = this.#held;
    const across = x - this.#held.x;
    const down = y - this.#held.y;
    const distance = Math.hypot(across, down);
    const push = Math.hypot(
      across / reach(across < 0 ? room.left : room.right),
      down / reach(down < 0 ? room.up : room.down),
    );
    const { run } = this.#move;
    this.#move =
      push < LEAST_PUSH
        ? STILL
        : {
            right: across / distance,
            forward: -down / distance,
            run: push >= (run ? WALK_BELOW : RUN_FROM),
          };
    const shown = distance === 0 ? 0 : (Math.min(1, push) * (RADIUS - KNOB_RADIUS)) / distance;
    this.#draw(across * shown, down * shown);
  }

  letGo() {
    this.#held = undefined;
    this.#move = STILL;
    this.#draw();
  }

  #draw(across = 0, down = 0) {
    const place = this.#held
      ? `left:${this.#held.ringX - RADIUS}px;top:${this.#held.ringY - RADIUS}px;`
      : 'left:max(24px,env(safe-area-inset-left));bottom:max(24px,env(safe-area-inset-bottom));opacity:0.6;';
    // Running shows as a thicker ring too, since color alone is never the only signal.
    const edge = this.#move.run ? '6px solid #fff' : '2px solid #fffc';
    this.#ring.style.cssText = `${circle(RADIUS)}${place}pointer-events:none;border:${edge};background:#0005;`;
    this.#knob.style.cssText = `${circle(KNOB_RADIUS)}left:50%;top:50%;margin:-${KNOB_RADIUS}px;background:#fffd;transform:translate(${across}px,${down}px);`;
  }
}
