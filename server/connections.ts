import type { Server } from 'node:http';
import type { Socket } from 'node:net';

export interface ConnectionLimits {
  mostVisitors: number;
  mostConnectionsEach: number;
  slowestRequestSeconds: number;
}

/** Keeps strangers from using up the connections that players need. */
export class Connections {
  constructor(_limits: ConnectionLimits) {}
  watch(_server: Server) {}
  /** This connection turned out to be from a signed-in device. */
  know(_socket: Socket, _device: string) {}
}
