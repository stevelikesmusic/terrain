import type { Design } from '@terrain/shared/design/format.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { BodyView } from './body-view.ts';
import { boundsOf } from './bounds.ts';
import { easeTo } from './easing.ts';
import type { Mind } from './mind.ts';
import type { StandingBody } from './standing.ts';
import { type GroundAt, Stroll, type StrollOptions } from './strolling.ts';

/** How eagerly a body goes to another pose, for each second, and how long that takes. */
const SETTLES = 9;
const SETTLES_FOR_SECONDS = 0.8;

/** One creature that moves its body as it goes from place to place. Whose it is makes no difference. */
export class Moving {
  readonly design: Design;
  readonly #stroll: Stroll;
  #volumes: Volume[] = [];
  /** How long it still takes to get to a new pose. */
  #easing = 0;
  #reach = 0;

  constructor(design: Design, standing: StandingBody, options: StrollOptions = {}) {
    this.design = design;
    this.#stroll = new Stroll(standing, options);
    this.#reach = reachOf(standing);
  }

  /** Where it is in the world, once it has gone somewhere. */
  get at() {
    return this.#stroll.at;
  }

  /** How it is in the water, if that carries it. */
  get inWater() {
    return this.#stroll.inWater;
  }

  /** How far its body reaches from there at most, in metres. */
  get reach() {
    return this.#reach;
  }

  /** Goes softly to a better way to stand, once that is known. */
  take(standing: StandingBody) {
    // On a quick computer, it can be found before the creature was ever drawn. Then there is nothing to go from.
    this.#easing = this.#volumes.length > 0 ? SETTLES_FOR_SECONDS : 0;
    this.#stroll.take(standing);
    this.#reach = reachOf(standing);
  }

  /** Lets time pass, in which it came here with this in mind. */
  go(seconds: number, place: Place, groundAt: GroundAt, mind?: Mind) {
    this.#stroll.go(seconds, place, groundAt, mind);
    const { volumes } = this.#stroll;
    this.#volumes = this.#easing > 0 ? easeTo(this.#volumes, volumes, seconds, SETTLES) : volumes;
    this.#easing -= seconds;
  }

  /** Where on the ground what it eats has dropped to, if it has. */
  get drops() {
    return this.#stroll.drops;
  }

  drawOn(view: BodyView) {
    view.object.position.copy(this.#stroll.at);
    view.object.quaternion.copy(this.#stroll.turn);
    view.draw(this.design, this.#volumes);
  }
}

/** From the ground under its middle to its furthest end, whichever way it bends. */
function reachOf({ volumes }: StandingBody) {
  const { back, front, top } = boundsOf(volumes);
  return front - back + top;
}
