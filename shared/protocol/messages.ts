import type { Pace, Place, Push } from '../movement/walk.ts';

/** One tick of a player's movement. Steps are numbered from 1 so repeats can be ignored. */
export interface Step extends Push {
  number: number;
}

/** From a device: every step the server has not confirmed yet, so losing a message loses nothing. */
export interface StepsMessage {
  type: 'steps';
  steps: Step[];
}

/** To a device when it joins. */
export interface WelcomeMessage {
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
  players: ({ id: number } & Place)[];
}

export type ServerMessage = WelcomeMessage | WorldMessage;

/** The most steps a device may send at once. */
export const MOST_STEPS = 60;
/** Bigger messages from a device are cut off before they are read. */
export const MOST_MESSAGE_BYTES = 8192;

/** Reads a message from a device. Undefined when it is not one a real client would send. */
export function readDeviceMessage(_text: string): StepsMessage | undefined {
  throw new Error('not built yet');
}
