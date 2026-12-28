import type { Server } from 'node:http';
import type { WorldSettings } from './world.ts';

export interface SocketOptions extends WorldSettings {
  /** A device that has not answered for this long is taken out of the world. */
  silentAfterSeconds: number;
}

/** Opens the world to devices at /world, and keeps it moving until the server closes. */
export function openWorld(_server: Server, _options: SocketOptions) {
  // Not built yet.
}
