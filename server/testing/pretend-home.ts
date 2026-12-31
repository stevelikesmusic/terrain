import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';

// Loaded before the real server, this gives the computer a home network that it does not have. The server says where
// it wants to listen, and really listens on this computer alone, so nothing is ever opened to a network.
const at = (address: string) => ({ address, family: 'IPv4', internal: false });
os.networkInterfaces = () => ({ en0: [at('192.168.77.20')] }) as never;

const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (this: net.Server, ...args: unknown[]) {
  const [port, address, ...rest] = args;
  if (typeof port !== 'number') return listen.apply(this, args as never);
  console.log(`Asked to listen at ${address}`);
  return listen.apply(this, [port, '127.0.0.1', ...rest] as never);
} as never;
syncBuiltinESMExports();
