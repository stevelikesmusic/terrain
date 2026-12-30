import type { Design } from '@terrain/shared/design/format.ts';
import type { Pace, Place } from '@terrain/shared/movement/walk.ts';
import type { Look, Seen } from '@terrain/shared/protocol/messages.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { Herd } from './herd.ts';
import type { Kind } from './kinds.ts';

interface AnimalOptions {
  tuning: Tuning;
  /** How a body gets about, as for a player's. */
  paceOf: (design: Design) => Pace;
  /** From 0 to 1. Everything that isn't planned comes from here. */
  chance: () => number;
}

/** Devices get places to the millimetre. More digits would only make every message longer. */
const short = (value: number) => Math.round(value * 1000) / 1000;

/** All the animals of one terrain. The server alone decides where they are and what they do. */
export class Animals {
  /** What they look like. It never changes. */
  readonly looks: Look[] = [];
  readonly #herds: Herd[];

  constructor(kinds: readonly Kind[], { tuning, paceOf, chance }: AnimalOptions) {
    let id = 0;
    this.#herds = kinds.map(({ design, ...kind }) => {
      const temper = { ...tuning.animals, ...tuning[kind.temper] };
      const herd = new Herd({ design, ...kind }, temper, paceOf(design), chance);
      // Players count up from 1, and animals down from -1.
      this.looks.push({ ids: herd.animals.map(() => --id), creature: design });
      return herd;
    });
  }

  tick(seconds: number, players: readonly Place[]) {
    for (const herd of this.#herds) herd.tick(seconds, players);
  }

  /** Where each of them is, by its number. */
  seen(): Seen[] {
    return this.#herds.flatMap(({ animals }, kind) =>
      animals.map(({ place: { x, z, heading } }, i) => ({
        id: this.looks[kind]?.ids[i] as number,
        x: short(x),
        z: short(z),
        heading: short(heading),
      })),
    );
  }
}
