import { pressesOf, type Toucher } from './presses.ts';
import type { TouchMap } from './touch-map.ts';

/* Presses every creature's body into the map, as hard as it is big and fast. */

/** Slower than this, and it hardly goes anywhere. */
const GOES_METRES_PER_SECOND = 0.5;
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
      const [east, south] = was ? [x - was.x, z - was.z] : [0, 0];
      const far = Math.hypot(east, south);
      let speed = seconds > 0 ? far / seconds : 0;
      if (speed > PUT_THERE_METRES_PER_SECOND) speed = 0;
      const going = speed > GOES_METRES_PER_SECOND ? { x: east / far, z: south / far } : undefined;
      for (const press of pressesOf(toucher, speed, going)) this.#map.press(press);
    }
  }
}
