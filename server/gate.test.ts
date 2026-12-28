import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ROUTES } from './app.ts';
import { type Asked, ask, type Game, startGame } from './testing/game-server.ts';

let game: Game;
let ourPage: string;
let link: string;

async function open(options?: { overHttps: boolean }) {
  game = await startGame(options);
  await game.listen();
  const { port } = game.server.address() as AddressInfo;
  ourPage = `${options?.overHttps ? 'https' : 'http'}://127.0.0.1:${port}`;
  link = game.signIn.makeLink(game.saves.addPlayer('Fern'), 'tablet', new Date(game.clock.now));
}
beforeEach(() => open());
afterEach(() => game.close());

const get = (path: string, headers: Record<string, string> = {}) =>
  ask(game.server, path, { headers });
const signInWith = (secret: string, { headers, ...rest }: Asked = {}) =>
  ask(game.server, '/sign-in', {
    method: 'POST',
    headers: { origin: ourPage, 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ link: secret }),
    ...rest,
  });
const cookieIn = (answer: Awaited<ReturnType<typeof ask>>) =>
  answer.headers['set-cookie']?.[0]?.split(';')[0] ?? '';

describe('a stranger', () => {
  test('gets the same answer for everything, whether it exists or not', async () => {
    const answerTo = async (path: string, asked?: Asked) => {
      const { headers, ...answer } = await ask(game.server, path, asked);
      const { date: _, ...others } = headers;
      return { ...answer, headers: others };
    };
    const refusal = await answerTo('/nothing-here');
    expect(refusal.status).toBe(401);
    const paths = [
      ...Object.keys(ROUTES),
      ...game.files.map((file) => `/${file}`),
      ...['/', '/sign-in', '/SKY', '//sky', '/sky/', '/sky?x', '/./sky', '/a/../sky', '/%73ky'],
      ...['/..%2f..%2fetc/passwd', '/../terrain.db', '/sign-in.db', '/%', '/%00', '*'],
    ];
    for (const path of paths) expect(await answerTo(path), path).toEqual(refusal);
    for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'])
      for (const path of ['/', '/sky', '/nothing-here'])
        expect(await answerTo(path, { method }), `${method} ${path}`).toEqual(refusal);
  });

  test.each([
    ['made up', 'terrain=made-up'],
    ['empty', 'terrain='],
    ['broken', 'terrain; =; terrain'],
    ['very long', `terrain=${'x'.repeat(8000)}`],
  ])('with a %s cookie is still a stranger', async (_, cookie) => {
    expect((await get('/sky', { cookie })).status).toBe(401);
  });

  test('sees a page that nobody can put inside their own, and that runs only its own script', async () => {
    const { headers, text } = await get('/');
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['content-security-policy']).toContain("default-src 'none'");
    expect(headers['content-security-policy']).not.toContain('unsafe');
    expect(headers['cache-control']).toBe('no-store');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(text).not.toContain('Fern');
  });
});

describe('a signed-in device', () => {
  test('gets the game, and is told when something does not exist', async () => {
    const { cookie } = game.newPlayer('Moss');
    expect((await get('/', { cookie })).text).toBe('<title>Terrain</title>');
    expect((await get('/assets/index-abc123.js', { cookie })).text).toBe('the game itself');
    expect((await get('/sky', { cookie })).status).toBe(200);
    expect((await get('/nothing-here', { cookie })).status).toBe(404);
  });

  test('is let in with the cookie of another program on this computer beside its own', async () => {
    const { cookie } = game.newPlayer('Moss');
    const both = `terrain=from-elsewhere; theme=dark; ${cookie}`;
    expect((await get('/sky', { cookie: both })).status).toBe(200);
  });

  test('is a stranger again as soon as it is removed, paused or unused for too long', async () => {
    const [removed, paused, old] = ['Moss', 'Reed', 'Dew'].map((name) => game.newPlayer(name));
    const device = game.signIn.devices().find(({ player }) => player === removed?.player);
    game.signIn.remove(device?.id ?? '');
    game.signIn.pause(paused?.player ?? '');
    expect((await get('/sky', { cookie: removed?.cookie ?? '' })).status).toBe(401);
    expect((await get('/sky', { cookie: paused?.cookie ?? '' })).status).toBe(401);
    expect((await get('/sky', { cookie: old?.cookie ?? '' })).status).toBe(200);
    game.clock.now += 91 * 24 * 3_600_000;
    expect((await get('/sky', { cookie: old?.cookie ?? '' })).status).toBe(401);
  });

  test('gets its full 90 days again each time the game opens', async () => {
    const { cookie } = game.newPlayer('Moss');
    const renewed = String((await get('/', { cookie })).headers['set-cookie']);
    expect(renewed.split('; ')).toEqual(
      expect.arrayContaining([cookie, 'HttpOnly', 'Max-Age=7776000']),
    );
  });

  test('may only look: nothing but reading is allowed on pages and files', async () => {
    const { cookie } = game.newPlayer('Moss');
    const answer = await ask(game.server, '/sky', { method: 'DELETE', headers: { cookie } });
    expect(answer.status).toBe(405);
  });
});

describe('using a link', () => {
  test('signs the device in, and only then says who is playing', async () => {
    const answer = await signInWith(link);
    expect(answer.status).toBe(200);
    expect(JSON.parse(answer.text)).toEqual({ nickname: 'Fern' });
    expect(answer.headers['cache-control']).toBe('no-store');
    expect((await get('/sky', { cookie: cookieIn(answer) })).status).toBe(200);
  });

  test('gives a cookie that scripts and other websites cannot use', async () => {
    const cookie = String((await signInWith(link)).headers['set-cookie']);
    expect(cookie).toMatch(/^terrain=[\w-]{43}; /);
    for (const rule of ['HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=7776000'])
      expect(cookie.split('; ')).toContain(rule);
    expect(cookie).not.toMatch(/Domain/i);
  });

  test('over https gives a cookie that is never sent over http, and refuses one from http', async () => {
    await game.close();
    await open({ overHttps: true });
    const cookie = String((await signInWith(link)).headers['set-cookie']);
    expect(cookie).toMatch(/^__Host-terrain=/);
    expect(cookie.split('; ')).toContain('Secure');
    const other = game.signIn.makeLink(game.saves.addPlayer('Moss'), 'x', new Date(game.clock.now));
    const copied = game.signIn.useLink(other, false, new Date(game.clock.now))?.secret;
    expect((await get('/sky', { cookie: `__Host-terrain=${copied}` })).status).toBe(401);
  });

  test('is not done by opening its page, as chat apps do to show a preview', async () => {
    await get('/sign-in');
    await get(`/sign-in?link=${link}`);
    expect((await signInWith(link)).status).toBe(200);
  });

  test('lets in only one of two devices that try at the same moment', async () => {
    const answers = await Promise.all([signInWith(link), signInWith(link), signInWith(link)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 401, 401]);
  });

  test.each<[string, () => Record<string, string>]>([
    ['another website', () => ({ origin: 'https://example.com' })],
    ['another port on this computer', () => ({ origin: 'http://127.0.0.1:1' })],
    ['our name with another scheme', () => ({ origin: ourPage.replace('http:', 'https:') })],
    ['a page that hides where it is from', () => ({ origin: 'null' })],
  ])('is refused from %s, and the link stays good', async (_, headers) => {
    expect((await signInWith(link, { headers: headers() })).status).toBe(401);
    expect((await signInWith(link)).status).toBe(200);
  });

  test('is refused when the request does not say where it is from', async () => {
    const answer = await ask(game.server, '/sign-in', {
      method: 'POST',
      body: JSON.stringify({ link }),
    });
    expect(answer.status).toBe(401);
  });

  test.each([
    ['nothing', ''],
    ['junk', '{'],
    ['no link', '{}'],
    ['a list', '[]'],
    ['nothing at all, in JSON', 'null'],
    ['a number', '{"link":1}'],
    ['a guess', '{"link":"guess"}'],
  ])('with %s is refused and the server goes on', async (_, body) => {
    expect((await signInWith('', { body })).status).toBe(401);
    expect((await signInWith(link)).status).toBe(200);
  });

  test('is refused when the request is far too long, even with a good link in it', async () => {
    const body = JSON.stringify({ link }) + ' '.repeat(100_000);
    // The server may hang up before it has heard everything, which is a refusal too.
    const status = await signInWith('', { body }).then(
      (answer) => answer.status,
      () => 'hung up',
    );
    expect(status).not.toBe(200);
    expect((await signInWith(link)).status).toBe(200);
  });

  test('on a signed-in device takes the place of its old sign-in', async () => {
    const { cookie } = game.newPlayer('Moss');
    expect((await signInWith(link, { headers: { cookie } })).status).toBe(200);
    expect((await get('/sky', { cookie })).status).toBe(401);
  });
});
