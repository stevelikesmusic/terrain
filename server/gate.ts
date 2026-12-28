import type { IncomingMessage } from 'node:http';
import type { Connections } from './connections.ts';
import { isOurName } from './our-name.ts';
import { DEVICE_LASTS, type Device, type SignIn } from './sign-in.ts';

interface GateOptions {
  /** Whether players reach the server over https. The server cannot tell by itself, because a proxy may add it. */
  overHttps: boolean;
  /** Milliseconds, such as Date.now. */
  now: () => number;
  /** Told which connections belong to signed-in devices. */
  connections: Connections;
  /** This computer's address on the home network, when the game is open to it. */
  home?: string | undefined;
}

/** Decides who a request is from. Everything that arrives passes here before anything else looks at it. */
export class Gate {
  readonly #signIn: SignIn;
  readonly #options: GateOptions;
  readonly #cookie: string;

  constructor(signIn: SignIn, options: GateOptions) {
    this.#signIn = signIn;
    this.#options = options;
    // Browsers accept a name that starts with __Host- only over https and only from this very address.
    this.#cookie = options.overHttps ? '__Host-terrain' : 'terrain';
  }

  /** The signed-in device that sent this, or undefined for a stranger. */
  deviceOf(request: IncomingMessage): Device | undefined {
    const device = this.#find(request)?.device;
    if (device) this.#options.connections.know(request.socket, device.id);
    return device;
  }

  /** Whether this asks for the game by a name of its own, and not by one that some website pointed here. */
  isForUs({ headers }: IncomingMessage): boolean {
    return isOurName(headers.host, this.#options.home);
  }

  /**
   * Whether this was sent by our own page. Cookies come along with requests from other programs on this computer
   * too, so a cookie alone is not enough for anything that changes something or stays open.
   */
  isFromOurPage(request: IncomingMessage): boolean {
    const { headers } = request;
    const scheme = this.#options.overHttps ? 'https' : 'http';
    return this.isForUs(request) && headers.origin === `${scheme}://${headers.host}`;
  }

  /** Signs in the device that sent this. Returns the cookie to give it, or undefined if the link is no good. */
  useLink(request: IncomingMessage, link: string): { cookie: string; player: string } | undefined {
    const before = this.#find(request)?.secret;
    const { overHttps, now } = this.#options;
    const device = this.#signIn.useLink(link, overHttps, new Date(now()), before);
    return device && { cookie: this.#cookieFor(device.secret), player: device.player };
  }

  /** The device's cookie with its full time again, so that nobody who keeps playing is signed out. */
  renewedCookie(request: IncomingMessage): string | undefined {
    const found = this.#find(request);
    return found && this.#cookieFor(found.secret);
  }

  #find(request: IncomingMessage): { device: Device; secret: string } | undefined {
    const { overHttps, now } = this.#options;
    // Other programs on this computer can set a cookie with the same name, so each one gets a try.
    for (const part of (request.headers.cookie ?? '').split(';')) {
      const [name, secret] = part.trim().split('=', 2);
      if (name !== this.#cookie || !secret) continue;
      const device = this.#signIn.deviceWith(secret, overHttps, new Date(now()));
      if (device) return { device, secret };
    }
    return undefined;
  }

  #cookieFor(secret: string): string {
    const rules = ['HttpOnly', 'SameSite=Lax', 'Path=/', `Max-Age=${DEVICE_LASTS / 1000}`];
    if (this.#options.overHttps) rules.push('Secure');
    return [`${this.#cookie}=${secret}`, ...rules].join('; ');
  }
}
