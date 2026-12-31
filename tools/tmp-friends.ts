// node client/tmp-friends.ts <out.webm> <swim|eat> <friend's body>: two real players; filmed from the first one's screen
import { writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { chromium, type Page } from '@playwright/test';
import { saveDesign } from '@terrain/shared/design/save.ts';
import { openSaves } from '../server/saves.ts';
import { realServer } from '../server/testing/real-server.ts';
import { signInAt } from '../server/testing/visit.ts';
import { different } from './testing/moving/different.ts';
const [, , out, scene, body] = process.argv as string[];
const plant = foodPlantsOf(theValley()).find(({ kind }) => kind === 'skyplum')!;
const PLACES = scene === 'eat'
  ? [[plant.x - 3.4, plant.z - 2.6, 0.35], [plant.x - 1.15, plant.z, Math.PI / 2]]
  : [[25, 0, 1.57], [27.5, 2, 1.57]];
const server = await realServer();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-unsafe-webgpu'] });
try {
  const cookies = [await signInAt(server.address, server.data, 'Fern'), await signInAt(server.address, server.data, 'Moss')];
  for (const [i, n] of [1, Number(body)].entries()) {
    const put = await fetch(`${server.address}/creature`, { method: 'PUT', headers: { origin: server.address, cookie: cookies[i]! }, body: saveDesign(different[n - 1]!) });
    console.log('creature', n, put.status);
  }
  await server.kill();
  const db = new DatabaseSync(join(server.data, 'terrain.db'));
  const idOf = (name: string) => (db.prepare('SELECT id FROM players WHERE nickname = ?').get(name) as { id: string }).id;
  const ids = ['Fern', 'Moss'].map(idOf);
  db.close();
  const saves = openSaves(server.data, { backUpEveryMinutes: 60, latestBackupsToKeep: 1, daysOfBackupsToKeep: 1 });
  saves.savePlaces(new Map(ids.map((id, i) => [id, { x: PLACES[i]![0]!, z: PLACES[i]![1]!, heading: PLACES[i]![2]! }])));
  if (scene === 'eat') saves.saveFood(new Map([[ids[1]!, { share: 0.1, digesting: 0, hunger: 0 }]]));
  saves.close();
  await server.start();
  const pages = await Promise.all(cookies.map(async (cookie, i) => {
    const context = await browser.newContext({ viewport: i ? { width: 320, height: 200 } : { width: 800, height: 500 } });
    const [name, ...value] = cookie.split('=');
    await context.addCookies([{ name: name!, value: value.join('='), url: server.address }]);
    const page = await context.newPage();
    for (const kind of ['pageerror', 'console'] as const) page.on(kind as 'pageerror', (e: any) => { if (kind === 'pageerror' || e.type() === 'error') console.log(i, kind, e.message ?? e.text()); });
    await page.goto(`${server.address}/?sky=${tuning.sky.dayLightSeconds.value / 2}${i ? '&low' : ''}`);
    await page.waitForSelector('canvas[data-drawn]');
    return page;
  }));
  const [me, friend] = pages as [Page, Page];
  await me.waitForTimeout(4000);
  await me.evaluate(() => {
    const r = new MediaRecorder(document.querySelector('canvas')!.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 12e6 });
    const parts: Blob[] = []; r.ondataavailable = (e) => parts.push(e.data);
    (window as any).stopFilm = () => new Promise((ok) => { r.onstop = async () => { const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); ok(btoa(s)); }; r.stop(); });
    r.start();
  });
  const wait = (ms: number) => me.waitForTimeout(ms);
  if (scene === 'eat') {
    await wait(1000); console.log('eat offered', await friend.getByRole('button', { name: 'Eat' }).count());
    await friend.keyboard.press('KeyE'); await wait(4500);
  } else {
    await wait(700); await friend.keyboard.down('KeyA'); await wait(250); await me.keyboard.down('KeyA'); await wait(6500);
    await friend.keyboard.down('KeyD'); await wait(900); await friend.keyboard.up('KeyD'); await wait(1500);
    await friend.keyboard.up('KeyA'); await wait(300); await me.keyboard.up('KeyA'); await wait(2500);
  }
  writeFileSync(out!, Buffer.from((await me.evaluate(() => (window as any).stopFilm())) as string, 'base64'));
} finally { await browser.close(); await server.close(); }
