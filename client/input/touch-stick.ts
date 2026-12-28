import type { Move } from './controls.ts';

const RADIUS = 56;
const KNOB_RADIUS = 26;
/** A thumb resting on the stick is never perfectly still, so the smallest pushes do nothing. */
const LEAST_PUSH = 0.2;
/** Pushing to the edge runs. Slowing down takes a clear move back, so a shaky thumb does not flicker between them. */
const RUN_FROM = 0.95;
const WALK_BELOW = 0.75;

const circle = (radius: number) =>
  `position:absolute;box-sizing:border-box;border-radius:50%;width:${radius * 2}px;height:${radius * 2}px;`;

/** The stick a thumb moves with. It waits in the corner, and jumps to wherever the thumb lands. */
export class TouchStick {
  readonly #surface: HTMLElement;
  readonly #ring = document.createElement('div');
  readonly #knob = document.createElement('div');
  #center: { x: number; y: number } | undefined;
  #move: Move = { right: 0, forward: 0, run: false };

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

  hold(x: number, y: number) {
    const { left, right, top, bottom } = this.#surface.getBoundingClientRect();
    // The whole ring stays on the screen, or a thumb near the edge would have no room to push that way.
    this.#center = {
      x: Math.max(left + RADIUS, Math.min(right - RADIUS, x)),
      y: Math.max(top + RADIUS, Math.min(bottom - RADIUS, y)),
    };
    this.#ring.hidden = false;
    this.drag(x, y);
  }

  drag(x: number, y: number) {
    if (!this.#center) return;
    const across = x - this.#center.x;
    const down = y - this.#center.y;
    const distance = Math.hypot(across, down);
    const push = distance / RADIUS;
    this.#move =
      push < LEAST_PUSH
        ? { right: 0, forward: 0, run: false }
        : {
            right: across / distance,
            forward: -down / distance,
            run: push >= (this.#move.run ? WALK_BELOW : RUN_FROM),
          };
    const shown = Math.min(1, RADIUS / distance);
    this.#draw(across * shown, down * shown);
  }

  letGo() {
    this.#center = undefined;
    this.#move = { right: 0, forward: 0, run: false };
    this.#draw();
  }

  #draw(across = 0, down = 0) {
    const { left, top } = this.#surface.getBoundingClientRect();
    const place = this.#center
      ? `left:${this.#center.x - left - RADIUS}px;top:${this.#center.y - top - RADIUS}px;`
      : 'left:max(24px,env(safe-area-inset-left));bottom:max(24px,env(safe-area-inset-bottom));opacity:0.6;';
    // Running shows as a thicker ring too, since color alone is never the only signal.
    const edge = this.#move.run ? '6px solid #fff' : '2px solid #fffc';
    const inside = RADIUS - KNOB_RADIUS;
    this.#ring.style.cssText = `${circle(RADIUS)}${place}pointer-events:none;border:${edge};background:#0005;`;
    this.#knob.style.cssText = `${circle(KNOB_RADIUS)}left:50%;top:50%;margin:-${KNOB_RADIUS}px;background:#fffd;transform:translate(${(across * inside) / RADIUS}px,${(down * inside) / RADIUS}px);`;
  }
}
