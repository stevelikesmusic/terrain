import type { NetworkInterfaceInfo } from 'node:os';
import type { AddressInfo } from 'node:net';
import { describe, expect, test } from 'vitest';
import { homeAddress } from './home.ts';
import { ask, startGame } from './testing/game-server.ts';

const at = (address: string, family: 'IPv4' | 'IPv6' = 'IPv4') =>
  ({ address, family, internal: address === '127.0.0.1' }) as NetworkInterfaceInfo;
const loopback = [at('127.0.0.1')];
const home = { lo0: loopback, en0: [at('fe80::1', 'IPv6'), at('192.168.1.20')] };
const two = { ...home, en5: [at('10.0.0.7')] };
const outside = { lo0: loopback, en0: [at('203.0.113.9')] };

describe('the home network setting', () => {
  test('is off unless someone turns it on', () => {
    expect(homeAddress(undefined, home)).toBeUndefined();
    expect(homeAddress('', home)).toBeUndefined();
  });

  test.each([
    ['yes', home, '192.168.1.20'],
    ['10.0.0.7', two, '10.0.0.7'],
    ['172.31.0.4', { en0: [at('172.31.0.4')] }, '172.31.0.4'],
  ])('%s gives the address to use', (setting, networks, address) => {
    expect(homeAddress(setting, networks)).toBe(address);
  });

  test.each([
    ['yes, with two home networks', 'yes', two, /192\.168\.1\.20.*10\.0\.0\.7/],
    ['yes, without a home network', 'yes', { lo0: loopback }, /not on a home network/],
    ['yes, on the open internet', 'yes', outside, /not on a home network/],
    ['an address on the open internet', '203.0.113.9', outside, /not an address/],
    ['every address at once', '0.0.0.0', home, /not an address/],
    ["another computer's address", '192.168.1.99', home, /not an address/],
    ['a name', 'example.com', home, /not an address/],
    ['an address that only looks private', '172.32.0.4', { en0: [at('172.32.0.4')] }, /not an/],
  ])('refuses %s, and says why', (_, setting, networks, why) => {
    expect(() => homeAddress(setting, networks)).toThrow(why);
  });
});

test.each([
  ['192.168.1.20', '192.168.1.20', 200],
  ['another address', '192.168.1.99', 403],
  ['a website that points its name at the home network', 'example.com', 403],
])(
  'on the home network, a player who asks for %s is answered properly',
  async (_, name, status) => {
    // It listens on this computer alone even here. Only the name it answers to is that of the home network.
    const game = await startGame({ home: '192.168.1.20' });
    await game.listen();
    const { port } = game.server.address() as AddressInfo;
    const { cookie } = game.newPlayer('Fern');
    const link = game.signIn.makeLink(
      game.saves.playerNamed('Fern') ?? '',
      '',
      new Date(game.clock.now),
    );
    const host = `${name}:${port}`;
    const page = await ask(game.server, '/', { headers: { host, cookie } });
    const using = await ask(game.server, '/sign-in', {
      method: 'POST',
      headers: { host, origin: `http://${host}` },
      body: JSON.stringify({ link }),
    });
    await game.close();
    expect([page.status, using.status]).toEqual([status, status]);
  },
);
