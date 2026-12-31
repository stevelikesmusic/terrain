import type { Going } from './going.ts';
import type { Reach } from './mouth-reach.ts';
import { clamp, mix, Spring, soft, wrap } from './numbers.ts';
import type { Rest, Turn } from './posing.ts';

/** How eagerly a head of this size turns. A bigger one is heavier, so it is slower and nods deeper. */
const EAGER = { value: 9, atMetres: 0.18 };
/** How far it looks around, to the side and up or down, in radians. */
const GLANCE = { aside: 0.8, up: 0.3 };
/** Someone who walks looks where they go. */
const WHILE_MOVING = 0.35;
/** And someone who eats, at the grass. */
const WHILE_EATING = 0.3;
/** How much of a turn that is still to come it looks into at once, and how far at most. */
const INTO_TURN = 0.6;
const MOST_ASIDE = 0.95;
/** How much the neck helps the head to turn. */
const NECK = 0.4;
/** Someone who looks at something turns further, and more with the neck. */
const WATCHES = { aside: 1.4, neck: 0.6 };
/** How far the head and the neck of someone worn out hang, in radians. */
const HANGS = { head: 0.6, neck: 0.5 };
/** How eagerly the head goes down to eat and up again. */
const LOWERS = 4;
/** While it eats, its head goes a little up and down, in radians, and so many times a second. */
const BITES = { deep: 0.05, often: 1.1 };

/** A head that looks around, looks into a turn before the body follows, and is thrown a little by the steps. */
export class Head {
  readonly #random: () => number;
  readonly #far: number;
  readonly #aside: Spring;
  readonly #up: Spring;
  readonly #nod: Spring;
  readonly #low = new Spring(LOWERS, 1);
  readonly #turnsNeck = new Spring(LOWERS, 1);
  readonly #droops = new Spring(LOWERS, 1);
  #reach: Reach = { neck: 0, head: 0, bow: 0 };
  #seconds = 0;
  #glance = { aside: 0, up: 0, left: 0.6 };

  /** `far` is the share of its usual glances. */
  constructor(rest: Rest, random: () => number, far: number) {
    this.#random = random;
    this.#far = far;
    // As if it were a ball of the same weight.
    const size = Math.cbrt((rest.headRadius ** 2 * (rest.headLong + rest.headRadius)) / 2);
    const eager = EAGER.value * clamp(EAGER.atMetres / size, 0.55, 1.4);
    this.#aside = new Spring(eager, 0.9);
    this.#up = new Spring(eager, 0.9);
    this.#nod = new Spring(eager * 1.3, 0.45);
  }

  /**
   * Lets a short time pass. `jolt` is how hard the neck is thrown up, in metres a second for each second. `watches` is
   * how it would turn to look at someone, and `eats` how it holds itself while it eats.
   */
  go(
    seconds: number,
    going: Going,
    moving: number,
    jolt: number,
    {
      eats,
      droops = false,
      watches,
    }: {
      eats?: Reach | undefined;
      droops?: boolean | undefined;
      watches?: Turn | undefined;
    } = {},
  ) {
    this.#droops.go(droops ? 1 : 0, seconds);
    this.#seconds += seconds;
    // It keeps the last one as it comes up again.
    if (eats) this.#reach = eats;
    this.#low.go(eats && !watches ? 1 : 0, seconds);
    this.#turnsNeck.go(watches ? 1 : 0, seconds);
    const glance = this.#glance;
    glance.left -= seconds;
    if (glance.left < 0) {
      const wide = mix(1, WHILE_MOVING, moving) * this.#far;
      glance.left = 1.2 + this.#random() * 3;
      // Never where it looks already, or it would seem to stare.
      const side = glance.aside > 0 ? -1 : 1;
      glance.aside = side * (0.25 + 0.75 * this.#random()) * GLANCE.aside * wide;
      glance.up = (this.#random() - 0.5) * 2 * GLANCE.up * wide;
    }
    const turn = wrap(going.goalYaw - going.yaw) * INTO_TURN;
    const aside = watches
      ? soft(watches.yaw, WATCHES.aside)
      : soft(glance.aside * (eats ? WHILE_EATING : 1) + turn, MOST_ASIDE);
    this.#aside.go(aside, seconds);
    this.#up.go(watches?.pitch ?? glance.up, seconds);
    this.#nod.go(0, seconds, -clamp(jolt, -30, 30) * 0.5);
  }

  /** Which way it looks, from straight ahead of the body and level. */
  get looks(): Turn {
    const low = this.#low.value;
    const bites = BITES.deep * (0.5 - 0.5 * Math.cos(this.#seconds * BITES.often * 2 * Math.PI));
    const up = this.#up.value - HANGS.head * this.#droops.value;
    const pitch = mix(up, this.#reach.head + bites, low);
    return { yaw: this.#aside.value, pitch: pitch + soft(this.#nod.value, 0.12) * (1 - low) };
  }

  /** How worn out it looks, from 0 to 1. */
  get droop() {
    return this.#droops.value;
  }

  /** How far it sinks for its mouth to get there, as a share of its legs. */
  get bow() {
    return this.#reach.bow * this.#low.value;
  }

  get neck(): Turn {
    const share = mix(NECK, WATCHES.neck, this.#turnsNeck.value);
    return {
      yaw: this.#aside.value * share,
      pitch: mix(
        this.#up.value * NECK - HANGS.neck * this.#droops.value,
        this.#reach.neck,
        this.#low.value,
      ),
    };
  }
}
