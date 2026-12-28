import type { Server } from 'node:http';
import type { Socket } from 'node:net';

export interface ConnectionLimits {
  mostVisitors: number;
  mostConnectionsEach: number;
  slowestRequestSeconds: number;
}

/**
 * Keeps strangers from using up the connections that players need.
 *
 * A new connection says nothing about who it is from until its first request, so it is never refused: it may be a
 * player's. Until a signed-in device is known on it, it is a visitor's. When there are too many of those, the oldest one
 * from the address with the most makes room, so whoever opens many connections pushes out only their own.
 */
export class Connections {
  readonly #limits: ConnectionLimits;
  /** By address, oldest first. */
  readonly #visitors = new Map<string, Set<Socket>>();
  readonly #devices = new Map<string, Set<Socket>>();
  /** What to do when a visitor leaves or turns out to be a player. */
  readonly #endVisit = new WeakMap<Socket, () => void>();

  constructor(limits: ConnectionLimits) {
    this.#limits = limits;
  }

  watch(server: Server) {
    server.on('connection', (socket) => this.#addVisitor(socket));
  }

  /** This connection turned out to be from a signed-in device. */
  know(socket: Socket, device: string) {
    const endVisit = this.#endVisit.get(socket);
    if (!endVisit) return;
    endVisit();
    const count = add(this.#devices, device, socket);
    // Its older ones may be the one it plays on, so the newest goes.
    if (count > this.#limits.mostConnectionsEach) socket.destroy();
  }

  #addVisitor(socket: Socket) {
    // Never the address that a request claims to be passed on for, since anyone can write anything there.
    const address = socket.remoteAddress ?? '';
    // However little it sends at a time, a visitor is done by then.
    const timer = setTimeout(() => socket.destroy(), this.#limits.slowestRequestSeconds * 1000);
    const endVisit = () => {
      clearTimeout(timer);
      remove(this.#visitors, address, socket);
      this.#endVisit.delete(socket);
    };
    this.#endVisit.set(socket, endVisit);
    socket.on('close', endVisit);

    const fromHere = add(this.#visitors, address, socket);
    if (fromHere > this.#limits.mostConnectionsEach) this.#sendOldestAway(address);
    const all = [...this.#visitors.values()].reduce((sum, { size }) => sum + size, 0);
    if (all > this.#limits.mostVisitors) {
      const [busiest] = [...this.#visitors].reduce((most, next) =>
        next[1].size > most[1].size ? next : most,
      );
      this.#sendOldestAway(busiest);
    }
  }

  #sendOldestAway(address: string) {
    const [oldest] = this.#visitors.get(address) ?? [];
    if (!oldest) return;
    this.#endVisit.get(oldest)?.();
    oldest.destroy();
  }
}

/** Adds a connection for as long as it is open, and returns how many there are now under this name. */
function add(groups: Map<string, Set<Socket>>, name: string, socket: Socket): number {
  const group = groups.get(name) ?? new Set();
  groups.set(name, group.add(socket));
  socket.on('close', () => remove(groups, name, socket));
  return group.size;
}

function remove(groups: Map<string, Set<Socket>>, name: string, socket: Socket) {
  const group = groups.get(name);
  group?.delete(socket);
  if (group?.size === 0) groups.delete(name);
}
