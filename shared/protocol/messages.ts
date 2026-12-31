import type { AllowanceTuning } from '../biology/allowance.ts';
import type { Design } from '../design/format.ts';
import type { Passing } from '../movement/among-players.ts';
import type { BodySize } from '../movement/body-size.ts';
import type { Slowing } from '../movement/slowed.ts';
import type { Pace, Place, Push } from '../movement/walk.ts';
import type { BrowseSource } from '../world/browse.ts';
import type { SkyLengths } from '../world/sky.ts';

/** One tick of a player's movement. Steps are numbered from 1 so repeats can be ignored. */
export interface Step extends Push {
  number: number;
  /** The tick of the animals and the other players that the player saw. They are in the way where they were then. */
  sees?: number;
  /** It leads a player who let go out of another player. */
  out?: boolean;
}

/** From a device: every step the server has not confirmed yet, so losing a message loses nothing. */
export interface StepsMessage {
  type: 'steps';
  steps: Step[];
}

/** From a device: its player wants to drink, once the server has taken its steps up to `after`. */
export interface DrinkMessage {
  type: 'drink';
  after: number;
  steps?: never;
}

/** From a device: its player wants to eat, once the server has taken its steps up to `after`. */
export interface EatMessage {
  type: 'eat';
  after: number;
  steps?: never;
}

export type DeviceMessage = StepsMessage | DrinkMessage | EatMessage;

/** How a creature is for water, for its own player. */
export interface Water {
  /** From 0, none, to 1, a full drink. */
  left: number;
  /** Time to go and drink. */
  low: boolean;
  drinking: boolean;
}

/** How a creature is for food, for its own player. */
export interface Food {
  /** From 0, empty, to 1, a full stomach. What is eaten counts at once. */
  left: number;
  /** Time to go and eat. */
  low: boolean;
  /** It eats no more for now. */
  full: boolean;
  /** Hungry enough to eat grass and leaves. */
  peckish?: boolean;
  /** The grass or leaves that it is eating, while it does. */
  browsing?: { of: BrowseSource; at: number };
  /** The number of the plant that it is eating from, while it does. */
  eating?: number;
  /** The number of the fruit on that plant which it is eating. It is there whenever `eating` is. */
  fruit?: number;
}

/** To a page when it joins. */
export interface WelcomeMessage extends PlaceInWorld {
  /** When this page was opened, by the server's count. It shows this when it joins again by itself. */
  turn: number;
  /** Others are drawn as they were this long ago, so that the next word about them has usually arrived. */
  friendsBehindSeconds: number;
  /** How long this server's days and nights are, to light the valley by. */
  sky: SkyLengths;
  /** The body this player is in the world as. */
  creature: Design;
  /** Metres from the middle of its creature within which water can be drunk. */
  drinkReach?: number;
  /** How long a drink takes, to fill the drop by. */
  drinkSeconds?: number;
  /** Metres from the middle of its creature within which a plant can be eaten from. */
  eatReach?: number;
  /** How high it gets its mouth, for leaves. */
  mouthTop?: number;
  /** How long it takes to eat one fruit. */
  eatSeconds?: number;
  /** What the animals here look like. */
  animals?: Look[];
  /** The creatures of the other players who are here. */
  friends?: Friend[];
}

/** Another player's creature. Nothing else is told about a player: not their name, and not who they are in the saved game. */
export interface Friend {
  /** Their number in the world. */
  id: number;
  creature: Design;
  /** Metres from its middle that its mouth reaches, to draw it eating leaves. */
  eatReach?: number;
  /** The ground that it takes up. Without it, it is in nobody's way. */
  size?: BodySize;
}

/** To everyone else, when a player joins or comes back with another creature. It comes before any word of where that is. */
export interface FriendMessage extends Friend {
  type: 'friend';
}

/** One body that several creatures have. */
export interface Look {
  /** Their numbers in the world. */
  ids: number[];
  creature: Design;
  /** The ground that it takes up. Without it, it is in nobody's way. */
  size?: BodySize;
}

/** What the page for shaping a creature gets when it opens. */
export interface CreatureAnswer {
  /** Tells players on one device apart, to keep unsaved creatures by. It is not the player's id. */
  whose: string;
  /** The body this player made last, or null when they haven't made one. */
  saved: Design | null;
  /** The numbers that decide what may be made, as this server has them. */
  allowance: AllowanceTuning;
}

/** What the world itself says to someone who joins. */
export interface PlaceInWorld {
  type: 'welcome';
  you: number;
  tickSeconds: number;
  pace: Pace;
}

/** To every device each tick. */
export interface WorldMessage {
  type: 'world';
  tick: number;
  /** The last of this player's steps that the server has dealt with. */
  confirmed: number;
  players: SeenPlayer[];
  animals?: SeenAnimal[];
  /** Once anything has changed the pace of this player's creature. */
  slowed?: Slowing;
  /** How far this player is with getting through others, after the confirmed step. Left out when they aren't. */
  passing?: Passing;
  water?: Water;
  food?: Food;
  /** The plants that some fruit is gone from, by their numbers, with the numbers of the fruit that each still has. */
  picked?: [plant: number, left: number[]][];
  /** Grass and leaves that are eaten near this creature: the source, the number there, and the bites left. */
  browsed?: [of: BrowseSource, at: number, left: number][];
}

/** A creature's number in the world, and where it is. */
export type Seen = { id: number } & Place;

/** What a player's creature is seen to do. Never how hungry or thirsty it is. */
export interface Doing {
  /** It eats or drinks, with its head down. */
  eats?: boolean;
  /** The plant that it eats from, and which fruit there, by their numbers. */
  fruit?: { plant: number; fruit: number };
  /** The grass or leaves that it eats. */
  browsing?: { of: BrowseSource; at: number };
  /** It is worn out, and lets its head hang. */
  droops?: boolean;
}

/** A player. A device is not told here what its own one does, since it knows more about that. */
export type SeenPlayer = Seen & Doing;

/** An animal, and what it does with its head. */
export interface SeenAnimal extends Seen {
  /** It eats, with its head down. */
  eats?: boolean;
  /** The number of the player that it looks at. */
  watches?: number;
}

export type ServerMessage = WelcomeMessage | FriendMessage | WorldMessage;

/** Why the server closed a connection, as the number it closes with. */
export const CLOSED_BECAUSE = {
  /** The player went on on another device. */
  playingElsewhere: 4001,
  /** The player has to wait until someone else leaves. The reason that comes with it is the page's turn. */
  worldFull: 4002,
  /** The device may no longer play. */
  signedOut: 4003,
};

/** The most steps a device may send at once. */
export const MOST_STEPS = 60;
/** Bigger messages from a device are cut off before they are read. */
export const MOST_MESSAGE_BYTES = 8192;

/** Reads a message from a device. Undefined when it is not one a real client would send. */
export function readDeviceMessage(text: string): DeviceMessage | undefined {
  let message: unknown;
  try {
    message = JSON.parse(text);
  } catch {
    // It stays undefined, and is refused with everything else that is no message.
  }
  if (!isObject(message)) return undefined;
  if (message.type === 'drink' || message.type === 'eat')
    return readWish(message.type, message.after);
  if (message.type !== 'steps' || !Array.isArray(message.steps)) return undefined;
  if (message.steps.length > MOST_STEPS) return undefined;
  const steps = message.steps.map(readStep);
  return steps.every((step) => step !== undefined) ? { type: 'steps', steps } : undefined;
}

function readWish(type: 'drink' | 'eat', after: unknown): DrinkMessage | EatMessage | undefined {
  if (!Number.isSafeInteger(after) || Number(after) < 0) return undefined;
  return { type, after: Number(after) };
}

function readStep(value: unknown): Step | undefined {
  if (!isObject(value)) return undefined;
  const { number, x, z, run, sees, out } = value;
  if (!Number.isSafeInteger(number) || Number(number) < 1) return undefined;
  if (!Number.isFinite(x) || !Number.isFinite(z) || typeof run !== 'boolean') return undefined;
  if (sees !== undefined && !Number.isSafeInteger(sees)) return undefined;
  if (out !== undefined && typeof out !== 'boolean') return undefined;
  return {
    ...{ number: Number(number), x: Number(x), z: Number(z), run },
    ...(sees !== undefined && { sees: Number(sees) }),
    ...(out && { out }),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
