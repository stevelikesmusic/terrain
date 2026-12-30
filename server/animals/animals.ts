import type { Design } from '@terrain/shared/design/format.ts';
import type { Body } from '@terrain/shared/movement/bodies-apart.ts';
import { type BodySize, NO_SIZE } from '@terrain/shared/movement/body-size.ts';
import { Past } from '@terrain/shared/movement/past.ts';
import type { Pace, Place } from '@terrain/shared/movement/walk.ts';
import type { Look, Seen } from '@terrain/shared/protocol/messages.ts';
import { bodiesSeen } from '@terrain/shared/protocol/seen-bodies.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { groundOf, Herd } from './herd.ts';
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
  /** Where they were, as devices were told. */
  readonly #past: Past;

  constructor(kinds: readonly Kind[], { tuning, paceOf, chance }: AnimalOptions) {
    let id = 0;
    const { ticksPerSecond, animalsRememberedSeconds } = tuning.connection;
    this.#past = new Past(Math.ceil(ticksPerSecond * animalsRememberedSeconds));
    this.#herds = kinds.map(({ design, ...kind }) => {
      const pace = paceOf(design);
      const { size = NO_SIZE } = pace;
      const temper = { ...tuning.animals, ...tuning[kind.temper] };
      const herd = new Herd({ design, ...kind }, temper, pace, chance);
      // Players count up from 1, and animals down from -1.
      this.looks.push({
        ids: herd.animals.map(() => --id),
        creature: design,
        size,
      });
      return herd;
    });
  }

  /** A player whose size isn't known takes up no ground, but is still given room. */
  tick(seconds: number, players: readonly (Place & Partial<BodySize>)[]) {
    const all = players.map((player) => ({ ...NO_SIZE, ...player }));
    for (const herd of this.#herds) {
      const others = this.#herds.filter((one) => one !== herd);
      const strangers = others.flatMap(({ animals }) => animals.flatMap(groundOf));
      herd.tick(seconds, all, strangers);
    }
  }

  /** Keeps where they are now as what devices are told about this tick. */
  remember(tick: number) {
    this.#past.add(tick, bodiesSeen(this.looks, this.seen()));
  }

  /** Where they were at this tick, or are now. A tick too long ago counts as the oldest that is remembered. */
  bodiesAt(tick: number | undefined): readonly Body[] {
    return this.#past.at(tick)?.bodies ?? [];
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
