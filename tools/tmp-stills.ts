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
const [, , out, body, query, extra] = process.argv as string[];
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
  db.prepare('INSERT OR REPLACE INTO places (player,x,z,heading) VALUES (?,45,143,0)').run(id);
  db.close();
  await server.start();
  const context = await browser.newContext({ viewport: { width: 800, height: 500 } });
  const [name, ...value] = cookie.split('=');
  await context.addCookies([{ name: name!, value: value.join('='), url: server.address }]);
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('drawn')) console.log(m.text()); }); page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  if (query!.includes('low')) await page.addInitScript(() => localStorage.setItem('quality', 'low'));
  await page.goto(`${server.address}/?${query}`);
  await page.waitForSelector('canvas'); await page.waitForTimeout(6000);
  await page.mouse.move(400, 200); await page.mouse.down(); await page.mouse.move(400, 260, { steps: 6 }); await page.mouse.up();
  await page.keyboard.down('KeyW'); await page.waitForTimeout(2200);
  await page.screenshot({ path: out! });
  if (extra === 'under') { await page.keyboard.up('KeyW'); await page.mouse.move(400, 380); await page.mouse.down(); await page.mouse.move(400, 20, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(2500); await page.screenshot({ path: out!.replace('.png', '-under.png') }); }
  console.log('gpu', await page.evaluate(async () => { const a = await (navigator as any).gpu?.requestAdapter(); return a ? 'WebGPU ' + a.info?.vendor + ' ' + (document.querySelector('canvas')!.getContext('webgpu') ? 'in use' : 'not in use') : 'none'; }));
  console.log(await page.evaluate(() => document.querySelector('canvas')!.dataset.underwater));
} finally { await browser.close(); await server.close(); }
