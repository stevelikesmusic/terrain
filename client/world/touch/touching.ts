import { pressesOf, type Toucher } from './presses.ts';
import type { TouchMap } from './touch-map.ts';

/* Presses every creature's body into the map, as hard as it is big and fast. */

/** Faster than anything goes. Whatever seems faster has been put somewhere else. */
const PUT_THERE_METRES_PER_SECOND = 20;

export class Touching {
  readonly #map: TouchMap;
  /** Where each body was last. */
  readonly #was = new WeakMap<Toucher['object'], { x: number; z: number }>();

  constructor(map: TouchMap) {
    this.#map = map;
  }

  pass(seconds: number, around: { x: number; z: number }, touchers: Iterable<Toucher>) {
    this.#map.pass(seconds, around);
    for (const toucher of touchers) {
      const { x, z } = toucher.object.position;
      const was = this.#was.get(toucher.object);
      this.#was.set(toucher.object, { x, z });
      let speed = was && seconds > 0 ? Math.hypot(x - was.x, z - was.z) / seconds : 0;
      if (speed > PUT_THERE_METRES_PER_SECOND) speed = 0;
      for (const press of pressesOf(toucher, speed)) this.#map.press(press);
    }
  }
}
