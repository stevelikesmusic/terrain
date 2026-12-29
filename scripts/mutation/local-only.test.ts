import { createRequire } from 'node:module';
import net from 'node:net';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, expect, test, vi } from 'vitest';

/** Stryker keeps these to itself, so they are reached by where they are installed. An upgrade is checked too. */
const logging = async (file: string, name: string) => {
  const entry = createRequire(import.meta.url).resolve('@stryker-mutator/core');
  const path = join(dirname(entry), 'logging', file);
  return (await import(pathToFileURL(path).href))[name];
};

afterEach(() => {
  vi.restoreAllMocks();
});

test("Stryker's log server is only reachable from this computer", async () => {
  const LoggingServer = await logging('logging-server.js', 'LoggingServer');
  // Stands in for the real thing, so that nothing is opened even when this test fails.
  const listen = vi.spyOn(net.Server.prototype, 'listen').mockImplementation(function (
    this: net.Server,
    ...args: unknown[]
  ) {
    this.address = () => ({ port: 1, address: '', family: 'IPv4' });
    (args.at(-1) as () => void)();
    return this;
  });
  await new LoggingServer({ log() {} }).listen();
  expect(listen).toHaveBeenCalledTimes(1);
  expect(listen.mock.calls[0]).toContain('127.0.0.1');
});

test("Stryker's workers still reach their log server", async () => {
  const LoggingServer = await logging('logging-server.js', 'LoggingServer');
  const LoggingClient = await logging('logging-client.js', 'LoggingClient');
  const LoggingEvent = await logging('logging-event.js', 'LoggingEvent');
  const listen = vi.spyOn(net.Server.prototype, 'listen');
  const heard: string[] = [];
  const server = new LoggingServer({
    log: (event: { categoryName: string }) => heard.push(event.categoryName),
  });
  const address = await server.listen();
  // Watched while it is open for real, too.
  expect((listen.mock.contexts[0] as net.Server).address()).toMatchObject({ address: '127.0.0.1' });
  const client = new LoggingClient('debug', address);
  await client.openConnection();
  client.log(LoggingEvent.create('a worker', 'info', ['hello']));
  await expect.poll(() => heard).toEqual(['a worker']);
  await client.dispose();
  await server.dispose();
});
