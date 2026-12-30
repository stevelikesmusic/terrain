import clearance from './clearance.json' with { type: 'json' };
import { keptOfTrunk, type Outline, type Trunk } from './covering.ts';

/** A trunk that is not drawn whole, and the share of it that is. */
export interface Faded {
  x: number;
  z: number;
  kept: number;
}

type Place = { x: number; z: number };

/** Which trunks are partly see-through. Each goes gently to what it should be, and gently back. */
export class TrunkFades {
  #trunks: readonly (Place & Trunk)[];
  /** The share drawn of each trunk that is not whole, by its place in the list. */
  #kept = new Map<number, number>();

  constructor(trunks: readonly (Place & Trunk)[]) {
    this.#trunks = trunks;
  }

  /** Lets time pass, with the eye here. Returns the most see-through first, as many as the picture can take. */
  pass(seconds: number, eye: Place, creature: Outline | undefined): Faded[] {
    const { perSecond, most } = clearance.trunk;
    const left = Math.exp(-perSecond * seconds);
    const faded: Faded[] = [];
    for (const [i, trunk] of this.#trunks.entries()) {
      const wanted = keptOfTrunk(eye, creature, trunk);
      const kept = wanted + ((this.#kept.get(i) ?? 1) - wanted) * left;
      if (wanted === 1 && kept > 0.99) this.#kept.delete(i);
      else {
        this.#kept.set(i, kept);
        faded.push({ x: trunk.x, z: trunk.z, kept });
      }
    }
    return faded.sort((a, b) => a.kept - b.kept).slice(0, most);
  }
}
