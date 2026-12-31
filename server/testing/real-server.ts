import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { everyoneIsGrown } from './grown.ts';
import file from '@terrain/shared/tuning/tuning.json' with { type: 'json' };

const main = fileURLToPath(new URL('../main.ts', import.meta.url));

/** A real server with a folder of its own, which a test can stop and start again at the same address. */
export async function realServer({
  mostPlayers = file.connection.mostPlayers.value,
  homeMetres = file.grazers.homeMetres.value,
  /** Whether new players hatch and grow up. Otherwise they are grown, so that nobody has to wait for that. */
  growsUp = false,
} = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'terrain-'));
  const tuning = join(folder, 'tuning.json');
  const { connection, grazers } = file;
  await writeFile(
    tuning,
    JSON.stringify({
      ...file,
      connection: { ...connection, mostPlayers: { ...connection.mostPlayers, value: mostPlayers } },
      grazers: { ...grazers, homeMetres: { ...grazers.homeMetres, value: homeMetres } },
    }),
  );
  if (!growsUp) everyoneIsGrown(join(folder, 'data'));
  let running: ChildProcess | undefined;
  let address = '';

  const start = async () => {
    const server = spawn(process.execPath, [main], {
      env: {
        ...process.env,
        PORT: address ? new URL(address).port : '0',
        TERRAIN_TUNING: tuning,
        TERRAIN_DATA: join(folder, 'data'),
      },
    });
    running = server;
    let said = '';
    address = await new Promise<string>((ready, failed) => {
      const listen = (chunk: Buffer) => {
        said += chunk;
        const found = /Terrain is at (\S+)/.exec(said)?.[1];
        if (found) ready(found);
      };
      server.stdout.on('data', listen);
      server.stderr.on('data', listen);
      server.on('close', () => failed(new Error(`The server stopped: ${said}`)));
    });
  };
  /** As a crash or a power cut would: it gets no chance to save. */
  const kill = async () => {
    const server = running;
    running = undefined;
    if (!server) return;
    const stopped = new Promise((done) => server.on('close', done));
    server.kill('SIGKILL');
    await stopped;
  };
  /** As on a computer that is far too busy: for a while it does nothing at all, and then goes on. */
  const stall = async (ms: number) => {
    running?.kill('SIGSTOP');
    await new Promise((over) => setTimeout(over, ms));
    running?.kill('SIGCONT');
  };
  await start();
  return {
    stall,
    address,
    data: join(folder, 'data'),
    start,
    kill,
    async close() {
      await kill();
      await rm(folder, { recursive: true });
    },
  };
}

export type RealServer = Awaited<ReturnType<typeof realServer>>;
