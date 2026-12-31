// node client/tmp-valley.ts <out.webm> <body number>: the real game with its own server and data, from the player's camera
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { chromium } from '@playwright/test';
import { saveDesign } from '@terrain/shared/design/save.ts';
import { realServer } from '../server/testing/real-server.ts';
import { signInAt } from '../server/testing/visit.ts';
import { different } from './testing/moving/different.ts';
import { openSaves } from '../server/saves.ts';
const SETTINGS = { backUpEveryMinutes: 60, latestBackupsToKeep: 1, daysOfBackupsToKeep: 1 };
const [, , out, body] = process.argv as string[];
const server = await realServer();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-unsafe-webgpu'] });
try {
  const cookie = await signInAt(server.address, server.data, 'Fern');
  const put = await fetch(`${server.address}/creature`, { method: 'PUT', headers: { origin: server.address, cookie }, body: saveDesign(different[Number(body) - 1]!) });
  console.log('creature', put.status);
  await server.kill();
  const file = 'terrain.db';
  const db = new DatabaseSync(join(server.data, file));
  const { id } = db.prepare('SELECT id FROM players').get() as { id: string };
  db.prepare('INSERT OR REPLACE INTO places (player,x,z,heading) VALUES (?,?,?,?)').run(id, ...(process.env.AT ?? '45,143,0').split(',').map(Number));
  db.close();
  if (process.env.MOVES === 'drink') { const saves = openSaves(server.data, SETTINGS); saves.saveWater(new Map([[id, { share: 0.1, thirst: 0 }]])); saves.close(); }
  await server.start();
  const context = await browser.newContext({ viewport: { width: 800, height: 500 } });
  const [name, ...value] = cookie.split('=');
  await context.addCookies([{ name: name!, value: value.join('='), url: server.address }]);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await page.goto(`${server.address}/?sky=${tuning.sky.dayLightSeconds.value / 2}`);
  await page.waitForSelector('canvas'); await page.waitForTimeout(6000);
  await page.mouse.move(400, 200); await page.mouse.down(); await page.mouse.move(400, 260, { steps: 6 }); await page.mouse.up();
  await page.evaluate(() => {
    const stream = document.querySelector('canvas')!.captureStream(30);
    const r = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 12e6 });
    const parts: Blob[] = []; r.ondataavailable = (e) => parts.push(e.data);
    (window as any).stopFilm = () => new Promise((ok) => { r.onstop = async () => { const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); ok(btoa(s)); }; r.stop(); });
    r.start();
  });
  await page.waitForTimeout(1200);
  if (process.env.MOVES === 'wade') { await page.keyboard.down('KeyA'); await page.waitForTimeout(5000); await page.keyboard.up('KeyA'); await page.keyboard.down('KeyD'); await page.waitForTimeout(5000); await page.keyboard.up('KeyD'); }
  else if (process.env.MOVES === 'drink') { console.log('drink button', await page.getByRole('button', { name: 'Drink' }).count()); await page.keyboard.press('KeyE'); await page.waitForTimeout(3500); await page.keyboard.down('KeyA'); await page.waitForTimeout(3500); await page.keyboard.up('KeyA'); }
  else if (process.env.MOVES === 'under') { await page.mouse.move(400, 380); await page.mouse.down(); await page.mouse.move(400, 20, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(1500); await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW'); await page.waitForTimeout(1500); }
  else {
  await page.keyboard.down('KeyW'); await page.waitForTimeout(3000);
  await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyW'); await page.waitForTimeout(1300);
  await page.keyboard.up('KeyD'); await page.waitForTimeout(2000);
  }
  writeFileSync(out!, Buffer.from(await page.evaluate(() => (window as any).stopFilm()) as string, 'base64'));
} finally { await browser.close(); await server.close(); }
