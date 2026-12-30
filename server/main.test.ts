import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  truncate,
  writeFile,
} from 'node:fs/promises';
import { request } from 'node:http';
import { type AddressInfo, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { roomOf } from '@terrain/shared/movement/room.ts';
import type {
  ServerMessage,
  WelcomeMessage,
  WorldMessage,
} from '@terrain/shared/protocol/messages.ts';
import file from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { afterEach, beforeEach, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { askForAdministratorLink } from './commands.ts';
import { openSaves } from './saves.ts';
import { openSignIn } from './sign-in.ts';
import { linkFor, signInAt } from './testing/visit.ts';

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'terrain-'));
});
afterEach(() => rm(folder, { recursive: true }));

/** Starts the real server with this tuning file, until it stops by itself or the visit to the game is over. */
async function start(
  tuning: string,
  visit = async (_address: string) => {},
  data = 'data',
  more = {},
) {
  const path = join(folder, 'tuning.json');
  await writeFile(path, tuning);
  const server = spawn(process.execPath, [fileURLToPath(new URL('main.ts', import.meta.url))], {
    env: {
      ...process.env,
      PORT: '0',
      TERRAIN_TUNING: path,
      TERRAIN_DATA: join(folder, data),
      ...more,
    },
  });
  let said = '';
  let visiting: Promise<void> | undefined;
  const code = await new Promise<number | null>((done) => {
    const listen = (chunk: Buffer) => {
      said += chunk;
      const address = /Terrain is at (\S+)/.exec(said)?.[1];
      if (address) visiting ??= visit(address).finally(() => server.kill());
    };
    server.stdout.on('data', listen);
    server.stderr.on('data', listen);
    server.on('close', done);
  });
  await visiting;
  return { said, code };
}

const withNight = (nightSeconds: unknown) =>
  JSON.stringify({ ...file, sky: { ...file.sky, nightSeconds } });

test('a bad number stops the server before anyone can join, and says what to fix', async () => {
  const { said, code } = await start(
    withNight({ value: -5, min: 30, max: 1800, about: 'Seconds of night.' }),
  );
  expect(code).toBe(1);
  expect(said).toContain('sky.nightSeconds is -5, but must be from 30 to 1800.');
  expect(said).not.toContain('Terrain is at');
});

test('a changed number is announced and kept in the history when the server starts', async () => {
  await start(JSON.stringify(file));
  const { said } = await start(
    withNight({ value: 31, min: 30, max: 1800, about: 'Seconds of night.' }),
  );
  const was = file.sky.nightSeconds.value;
  expect(said).toContain(`sky.nightSeconds changed from ${was} to 31`);
  expect(await readFile(join(folder, 'data', 'tuning-history.jsonl'), 'utf8')).toContain('"to":31');
});

test('changed numbers reach the running game', async () => {
  const about = 'Changed for this test.';
  const changed = {
    ...file,
    sky: {
      dayLightSeconds: { value: 0.1, min: 0, max: 1, about },
      nightSeconds: { value: 1000, min: 0, max: 1000, about },
    },
    movement: {
      walkMetresPerSecond: { value: 7, min: 0, max: 10, about },
      runMetresPerSecond: { value: 9, min: 0, max: 10, about },
      stopShortOfEdgeMetres: { value: 8, min: 0, max: 10, about },
    },
  };
  await start(JSON.stringify(changed), async (address) => {
    const cookie = await signInAt(address, join(folder, 'data'), 'Fern');
    const sky = async () => (await fetch(`${address}/sky`, { headers: { cookie } })).json();
    await expect.poll(sky).toMatchObject({ phase: 'night' });

    const socket = new WebSocket(`${address.replace('http', 'ws')}/world`, {
      origin: address,
      headers: { cookie },
    });
    const welcome = await new Promise((arrived, failed) => {
      socket.on('message', (data) => arrived(JSON.parse(String(data))));
      socket.on('error', failed);
    });
    socket.terminate();
    expect(welcome).toMatchObject({
      pace: { walkMetresPerSecond: 7, runMetresPerSecond: 9, stopShortOfEdgeMetres: 8 },
    });
  });
});

test('the server says how much room a body needs between the trees', async () => {
  await start(JSON.stringify(file), async (address) => {
    const cookie = await signInAt(address, join(folder, 'data'), 'Fern');
    const socket = new WebSocket(`${address.replace('http', 'ws')}/world`, {
      origin: address,
      headers: { cookie },
    });
    const welcome = await new Promise((arrived, failed) => {
      socket.on('message', (data) => arrived(JSON.parse(String(data))));
      socket.on('error', failed);
    });
    socket.terminate();
    expect(welcome).toMatchObject({
      pace: {
        roomMetres: roomOf(starter, {
          leastRoomMetres: file.trunks.leastRoomMetres.value,
          mostRoomMetres: file.trunks.mostRoomMetres.value,
        }),
        turnAsideMetres: file.trunks.turnAsideMetres.value,
      },
    });
  });
});

test('a damaged saved game stops the server, and says what is wrong and where to look', async () => {
  await mkdir(join(folder, 'data'));
  await writeFile(join(folder, 'data', 'terrain.db'), 'This was a saved game once. '.repeat(100));
  const { said, code } = await start(JSON.stringify(file));
  expect(code).toBe(1);
  expect(said).toContain('terrain.db cannot be used: it is damaged.');
  expect(said).toContain('README');
  expect(said).not.toContain('Terrain is at');
});

test('an emptied saved game stops the server, and says how to go back or start again', async () => {
  const data = join(folder, 'data');
  await start(JSON.stringify(file));
  // The server makes its first backup as it starts.
  expect(await readdir(join(data, 'backups'))).toHaveLength(1);
  await truncate(join(data, 'terrain.db'));
  const { said, code } = await start(JSON.stringify(file));
  expect(code).toBe(1);
  expect(said).toContain('terrain.db cannot be used: it is missing or empty');
  expect(said).toContain('README');
  expect(said).toContain(`To start a new game instead, move the whole folder ${data} away.`);
  expect(said).not.toContain('Terrain is at');
});

test('a second server is refused without advice to restore a backup', async () => {
  await start(JSON.stringify(file), async () => {
    const { said, code } = await start(JSON.stringify(file));
    expect(code).toBe(1);
    expect(said).toContain('another server is using it');
    expect(said).not.toContain('README');
  });
});

test('what the server writes is for this user of the computer alone', async () => {
  await start(JSON.stringify(file));
  const data = join(folder, 'data');
  const files = await readdir(data, { recursive: true });
  expect(files).toContain('terrain.db');
  expect(files).toContain('sign-in.db');
  for (const name of files) {
    const { mode } = await stat(join(data, name));
    expect(mode & 0o077, name).toBe(0);
  }
});

test('the link for signing in is never in what the server says', async () => {
  let link = '';
  const { said } = await start(JSON.stringify(file), async (address) => {
    link = new URL(await linkFor(join(folder, 'data'), 'Fern')).hash.slice(1);
    const headers = { origin: address };
    await fetch(`${address}/sign-in#${link}`);
    await fetch(`${address}/sign-in`, { method: 'POST', headers, body: JSON.stringify({ link }) });
    await fetch(`${address}/sign-in`, { method: 'POST', headers, body: `{"link":"${link}"` });
  });
  expect(link).not.toBe('');
  expect(said).toContain('Terrain is at');
  expect(said).not.toContain(link);
  expect(said).not.toContain('Fern');
});

test('a data folder from before, open to everyone, becomes private', async () => {
  const data = join(folder, 'data');
  await mkdir(data);
  await chmod(data, 0o755);
  await start(JSON.stringify(file));
  expect((await stat(data)).mode & 0o777).toBe(0o700);
});

test('a data folder with too long a path is explained', async () => {
  const { said, code } = await start(JSON.stringify(file), undefined, 'd'.repeat(120));
  expect(code).toBe(1);
  expect(said).toMatch(/path .* too long/);
  expect(said).not.toContain('EINVAL');
});

test('a history of settings that cannot be written is reported, and the game starts', async () => {
  await mkdir(join(folder, 'data', 'tuning-history.jsonl'), { recursive: true });
  let status = 0;
  const { said } = await start(JSON.stringify(file), async (address) => {
    status = (await fetch(address)).status;
  });
  expect(status).toBe(401);
  expect(said).toContain('history of settings');
});

test('the administrator gets in with a link from the terminal, on another port than the game', async () => {
  const data = join(folder, 'data');
  let link = '';
  let players: unknown;
  const { said } = await start(JSON.stringify(file), async (address) => {
    await linkFor(data, 'Fern');
    const answer = await askForAdministratorLink(data);
    if ('problem' in answer) throw new Error(answer.problem);
    link = answer.link;
    const { origin, hash } = new URL(link);
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(origin).not.toBe(address);
    const send = async (action: string, body: object, secret = '') =>
      (
        await fetch(`${origin}/${action}`, {
          method: 'POST',
          headers: { origin, authorization: `Bearer ${secret}` },
          body: JSON.stringify(body),
        })
      ).json() as Promise<{ secret?: string; players?: unknown }>;
    const { secret } = await send('enter', { link: hash.slice(1) });
    ({ players } = await send('list', {}, secret));
  });
  expect(players).toEqual([expect.objectContaining({ nickname: 'Fern' })]);
  expect(said).not.toContain(new URL(link).hash.slice(1));
});

test('a deletion that was cut short is finished before anyone can join', async () => {
  const data = join(folder, 'data');
  await mkdir(data);
  const saves = openSaves(data, {
    backUpEveryMinutes: 60,
    latestBackupsToKeep: 1,
    daysOfBackupsToKeep: 1,
  });
  const signIn = openSignIn(data, saves);
  const player = saves.addPlayer('Fernanda');
  saves.backUpIfDue(new Date());
  signIn.shutOut(player);
  signIn.close();
  saves.close();
  let left: string[] = ['not looked'];
  await start(JSON.stringify(file), async () => {
    left = [];
    for (const name of await readdir(data, { recursive: true, withFileTypes: true }))
      if (name.isFile() && (await readFile(join(name.parentPath, name.name))).includes('Fernanda'))
        left.push(name.name);
  });
  expect(left).toEqual([]);
});

test('a home network setting that would open the game to more than a home stops it', async () => {
  const { said, code } = await start(JSON.stringify(file), undefined, 'data', {
    TERRAIN_HOME_NETWORK: '0.0.0.0',
  });
  expect(code).toBe(1);
  expect(said).toContain('TERRAIN_HOME_NETWORK');
  expect(said).not.toContain('Terrain is at');
});

/** Takes a port, and gives back its number. */
async function takePort() {
  const taking = createServer();
  await new Promise<void>((ready) => taking.listen(0, '127.0.0.1', ready));
  return { port: (taking.address() as AddressInfo).port, free: () => taking.close() };
}

/** Takes a port whose neighbor below is free, for the game to run on. */
async function takePortAboveAFreeOne(): ReturnType<typeof takePort> {
  const taken = await takePort();
  const below = createServer();
  const free = await new Promise<boolean>((answer) => {
    below.once('error', () => answer(false));
    below.listen(taken.port - 1, '127.0.0.1', () => answer(true));
  });
  if (free) {
    await new Promise((closed) => below.close(closed));
    return taken;
  }
  // Something else holds it, so another pair is needed.
  const next = await takePortAboveAFreeOne();
  taken.free();
  return next;
}

test("the administrator's page moves to another port when the one after the game's is taken", async () => {
  const taken = await takePortAboveAFreeOne();
  let link = '';
  await start(
    JSON.stringify(file),
    async () => {
      const answer = await askForAdministratorLink(join(folder, 'data'));
      link = 'link' in answer ? answer.link : answer.problem;
      expect((await fetch(link)).status).toBe(200);
    },
    'data',
    { PORT: String(taken.port - 1) },
  );
  taken.free();
  expect(link).toMatch(/^http:/);
  expect(new URL(link).port).not.toBe(String(taken.port));
});

test('a game port that is taken is explained', async () => {
  const taken = await takePort();
  const { said, code } = await start(JSON.stringify(file), undefined, 'data', {
    PORT: String(taken.port),
  });
  taken.free();
  expect(code).toBe(1);
  expect(said).toContain(`Port ${taken.port} is in use`);
  expect(said).not.toContain('EADDRINUSE');
});

const pretendHome = {
  NODE_OPTIONS: `--import=${new URL('testing/pretend-home.ts', import.meta.url).href}`,
};
const listensAt = (said: string) => said.match(/(?<=Asked to listen at )\S+/g);

test('without the home network setting, only this computer can reach anything', async () => {
  const { said } = await start(JSON.stringify(file), undefined, 'data', pretendHome);
  expect(listensAt(said)).toEqual(['127.0.0.1', '127.0.0.1']);
});

test("on the home network, the game is reached there, and the administrator's page is not", async () => {
  // This is not an address of the computer that runs the tests, so without the pretending it would be refused.
  const more = { ...pretendHome, TERRAIN_HOME_NETWORK: '192.168.77.20' };
  const links: string[] = [];
  const statuses: number[] = [];
  const visit = async (address: string) => {
    const data = join(folder, 'data');
    links.push(address, await linkFor(data, 'Fern'));
    const answer = await askForAdministratorLink(data);
    links.push('link' in answer ? answer.link : answer.problem);
    const { host, port } = new URL(address);
    for (const name of [host, `192.168.77.21:${port}`]) {
      const asking = request({ host: '127.0.0.1', port, headers: { host: name } });
      asking.end();
      const [response] = await once(asking, 'response');
      statuses.push(response.resume().statusCode);
    }
  };
  const { said } = await start(JSON.stringify(file), visit, 'data', more);
  expect(listensAt(said)).toEqual(['192.168.77.20', '127.0.0.1']);
  const [game, player, administrator] = links.map((link) => new URL(link).hostname);
  expect([game, player, administrator]).toEqual(['192.168.77.20', '192.168.77.20', '127.0.0.1']);
  // It knows its new name, and still no other.
  expect(statuses).toEqual([401, 403]);
});

test('two devices see the same animals in the valley, with their bodies, and see them move', async () => {
  const about = 'Changed for this test.';
  // Always on the move, so that the test doesn't have to wait until one has eaten enough.
  const restless = {
    ...file,
    grazers: {
      ...file.grazers,
      grazeSeconds: { value: 0.1, min: 0, max: 1, about },
      restSeconds: { value: 0.1, min: 0, max: 1, about },
    },
  };
  await start(JSON.stringify(restless), async (address) => {
    const devices = await Promise.all(
      ['Fern', 'Moss'].map(async (nickname) => {
        const cookie = await signInAt(address, join(folder, 'data'), nickname);
        const socket = new WebSocket(`${address.replace('http', 'ws')}/world`, {
          origin: address,
          headers: { cookie },
        });
        const messages: ServerMessage[] = [];
        socket.on('message', (data) => messages.push(JSON.parse(String(data))));
        const animalsAt = (tick: number) =>
          messages.find((one): one is WorldMessage => one.type === 'world' && one.tick === tick)
            ?.animals;
        return { messages, animalsAt };
      }),
    );
    const [one, two] = devices as [(typeof devices)[0], (typeof devices)[0]];
    await expect
      .poll(() => Math.min(one.messages.length, two.messages.length), { timeout: 10_000 })
      .toBeGreaterThan(60);
    const welcome = one.messages[0] as WelcomeMessage;
    const last = two.messages.at(-10) as WorldMessage;
    const { grazers, plodders, peepers } = file;
    const all = [grazers, plodders, peepers].map(({ groupSize }) => groupSize.value);
    expect(last.animals).toHaveLength(all.reduce((sum, count) => sum + count, 0));
    expect(one.animalsAt(last.tick)).toEqual(last.animals);
    const known = welcome.animals?.flatMap(({ ids }) => ids);
    expect(last.animals?.map(({ id }) => id)).toEqual(known);
    expect(welcome.animals?.every(({ creature }) => parseDesign(creature).ok)).toBe(true);
    const first = two.messages[1] as WorldMessage;
    expect(last.animals).not.toEqual(first.animals);
  });
});
