import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { type IncomingHttpHeaders, type Server, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AllowanceTuning } from '@terrain/shared/biology/allowance.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { createApp } from '../app.ts';
import { Connections } from '../connections.ts';
import { Gate } from '../gate.ts';
import { openSaves } from '../saves.ts';
import { openSignIn } from '../sign-in.ts';
import { NO_LIMITS } from './no-limits.ts';

const GAME = {
  'index.html': '<title>Terrain</title>',
  'assets/index-abc123.js': 'the game itself',
  'assets/deeper/tree.glb': 'a tree',
};

/** A server with real files, saves and sign-in in a folder of its own, and a clock that only moves when told. */
export async function startGame({
  overHttps = false,
  limits = {},
  home,
  allowance = tuning,
}: {
  allowance?: AllowanceTuning;
  overHttps?: boolean;
  limits?: object;
  home?: string;
} = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'terrain-'));
  const clientFolder = join(folder, 'client');
  for (const [name, content] of Object.entries(GAME)) {
    await mkdir(dirname(join(clientFolder, name)), { recursive: true });
    await writeFile(join(clientFolder, name), content);
  }
  const clock = { now: Date.UTC(2030, 0, 1) };
  const saves = openSaves(folder, {
    backUpEveryMinutes: 60,
    latestBackupsToKeep: 1,
    daysOfBackupsToKeep: 1,
  });
  const signIn = openSignIn(folder, saves);
  const now = () => clock.now;
  const allLimits = { ...NO_LIMITS, ...limits };
  const connections = new Connections(allLimits);
  const gate = new Gate(signIn, { overHttps, now, connections, home });
  const lengths = { dayLightSeconds: 100, nightSeconds: 50 };
  let broken = false;
  const closeFiles = () => {
    signIn.close();
    saves.close();
  };
  const server = createApp({
    clientFolder,
    lengths,
    now,
    gate,
    saves,
    connections,
    limits: allLimits,
    allowance,
  });
  return {
    server,
    gate,
    saves,
    signIn,
    clock,
    folder,
    clientFolder,
    files: Object.keys(GAME),
    /** A new player, and the cookie of a device signed in as them. */
    newPlayer(nickname: string) {
      const player = saves.playerNamed(nickname) ?? saves.addPlayer(nickname);
      const link = signIn.makeLink(player, 'tablet', new Date(clock.now));
      const secret = signIn.useLink(link, overHttps, new Date(clock.now))?.secret ?? '';
      return { player, cookie: `${overHttps ? '__Host-terrain' : 'terrain'}=${secret}` };
    },
    listen: () => new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready)),
    /** From now on, nothing can be read from or written to the saved game or the sign-in file. */
    loseFiles() {
      broken = true;
      closeFiles();
    },
    async close() {
      server.closeAllConnections();
      await new Promise((closed) => server.close(closed));
      if (!broken) closeFiles();
      await rm(folder, { recursive: true });
    },
  };
}

export type Game = Awaited<ReturnType<typeof startGame>>;

export interface Asked {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

/** Sends exactly this path and these headers, which `fetch` would tidy up first. */
export function ask(server: Server, path: string, { method = 'GET', headers, body }: Asked = {}) {
  const { port } = server.address() as AddressInfo;
  return new Promise<{ status: number; headers: IncomingHttpHeaders; text: string }>(
    (answered, failed) => {
      const sent = request(
        {
          host: '127.0.0.1',
          port,
          path,
          method,
          headers: { host: `127.0.0.1:${port}`, ...headers },
        },
        async (response) => {
          let text = '';
          for await (const chunk of response) text += chunk;
          answered({ status: response.statusCode ?? 0, headers: response.headers, text });
        },
      );
      sent.on('error', failed);
      sent.end(body);
    },
  );
}
