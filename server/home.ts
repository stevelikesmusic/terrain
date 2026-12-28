import type { NetworkInterfaceInfo } from 'node:os';
import { SavesProblem } from './database.ts';

/** The addresses that home networks use. The internet never leads to them. */
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/**
 * The address to open the game at for the home network, or undefined to keep it to this computer. The setting is empty,
 * "yes", or one of this computer's own addresses there.
 */
export function homeAddress(
  setting: string | undefined,
  networks: NodeJS.Dict<NetworkInterfaceInfo[]>,
): string | undefined {
  if (!setting) return undefined;
  const ours = Object.values(networks)
    .flatMap((addresses) => addresses ?? [])
    .filter(({ family, address }) => family === 'IPv4' && PRIVATE.test(address))
    .map(({ address }) => address);
  if (setting === 'yes') {
    if (ours.length === 1) return ours[0];
    throw new SavesProblem(
      ours.length === 0
        ? 'TERRAIN_HOME_NETWORK is on, but this computer is not on a home network.'
        : `This computer is on more than one network. Set TERRAIN_HOME_NETWORK to the right address: ${ours.join(' or ')}.`,
    );
  }
  if (ours.includes(setting)) return setting;
  throw new SavesProblem(
    `TERRAIN_HOME_NETWORK is ${setting}, which is not an address of this computer on a home network. Use "yes" to find the right one.`,
  );
}
