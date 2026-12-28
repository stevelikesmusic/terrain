import { createServer, type Server } from 'node:http';
import type { Saves } from './saves.ts';
import type { SignIn } from './sign-in.ts';

export interface AdministratorOptions {
  saves: Saves;
  signIn: SignIn;
  /** Milliseconds, such as Date.now. */
  now: () => number;
  /** Where players open the game. */
  gameAddress: string;
}

export interface Administrator {
  server: Server;
  /** Makes a link that lets one browser in as the administrator, and returns its secret. */
  makeLink(): string;
}

export function createAdministrator(_options: AdministratorOptions): Administrator {
  return { server: createServer((_, response) => response.end('{}')), makeLink: () => '' };
}
