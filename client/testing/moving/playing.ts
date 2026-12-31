import type { Design } from '@terrain/shared/design/format.ts';
import type { Pace, Place, Push } from '@terrain/shared/movement/walk.ts';
import type { Friend, ServerMessage } from '@terrain/shared/protocol/messages.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import type { Animals } from '../../../server/animals/animals.ts';
import { World } from '../../../server/world.ts';
import { Company } from '../../net/company.ts';

/*
 * Several players on real devices in one real world, over links that are as slow and uneven as wanted. Nothing is drawn.
 */

export const FRAME = 1 / 60;

export interface Link {
  /** One way, in seconds, and how much more than that it can be. */
  delay: number;
  uneven: number;
}

export interface Child {
  from: Place;
  design: Design;
  pace: Pace;
  /** What their thumb does after so many seconds, where they see their creature. */
  push(seconds: number, you: Place): Push;
}

/** What each device shows in one frame, and where the server has everyone. */
export interface Shown {
  you: Place;
  friends: Map<number, Place>;
  real: Place;
  /** The server lets them through others. */
  isThrough: boolean;
}

/** The same uneven numbers from 0 to 1 every time. */
function chances(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/** Lets them play for so many seconds. Gives each frame of each of them, in their order. */
export function playing(
  children: readonly Child[],
  { delay, uneven }: Link,
  seconds: number,
  animals?: Animals,
): Shown[][] {
  const chance = chances(7);
  const { pace } = children[0] as Child;
  const world = new World({
    ...tuning.connection,
    pace,
    ...(animals && { bodiesAt: (tick) => animals.bodiesAt(tick) }),
  });
  let now = 100;
  const wire = () => {
    const underWay: { due: number; arrive: () => void }[] = [];
    let last = 0;
    return {
      post(arrive: () => void) {
        // Messages never overtake each other.
        last = Math.max(last, now + delay + chance() * uneven);
        underWay.push({ due: last, arrive });
      },
      deliver() {
        while (underWay[0] && underWay[0].due <= now) underWay.shift()?.arrive();
      },
    };
  };
  const welcomes = children.map(({ from, pace }) => world.join(from, pace));
  const all: Friend[] = children.map(({ design: creature, pace: { size } }, i) => ({
    ...{ id: welcomes[i]?.you as number, creature },
    ...(size && { size }),
  }));
  const devices = children.map((child, i) => {
    const place = welcomes[i] as (typeof welcomes)[number];
    const [up, down] = [wire(), wire()];
    const company = new Company();
    const welcome: ServerMessage = {
      ...{ ...place, turn: 1, sky: tuning.sky, creature: child.design },
      friendsBehindSeconds: tuning.connection.friendsBehindSeconds,
      friends: all.filter(({ id }) => id !== place.you),
      ...(animals && { animals: animals.looks }),
    };
    down.post(() => company.hear(welcome, now));
    return { ...child, id: place.you, up, down, company, frames: [] as Shown[] };
  });
  for (let frame = 0; frame < seconds / FRAME; frame++) {
    now += FRAME;
    for (const { up, down } of devices) {
      up.deliver();
      down.deliver();
    }
    if (frame % 2 === 0) {
      world.tick();
      animals?.tick(1 / tuning.connection.ticksPerSecond, world.numberedBodies());
      animals?.remember(world.now);
      for (const { id, down, company } of devices) {
        const message = { ...world.seenBy(id), ...(animals && { animals: animals.seen() }) };
        down.post(() => company.hear(message, now));
      }
    }
    for (const { id, up, company, push, frames } of devices) {
      const before = company.you();
      const still = { x: 0, z: 0, run: false };
      const steps = company.pass(FRAME, before ? push(frame * FRAME, before) : still, now);
      if (steps) up.post(() => world.receive(id, steps));
      const you = company.you();
      const real = world.placeOf(id);
      if (you && real) {
        const isThrough = world.seenBy(id).passing?.through !== undefined;
        frames.push({ you, friends: company.others(now), real, isThrough });
      }
    }
  }
  return devices.map(({ frames }) => frames);
}
