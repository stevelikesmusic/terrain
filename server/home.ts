import type { NetworkInterfaceInfo } from 'node:os';

type Networks = NodeJS.Dict<NetworkInterfaceInfo[]>;

export function homeAddress(_setting: string | undefined, _networks: Networks): string | undefined {
  return 'not made yet';
}
