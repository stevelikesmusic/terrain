// EMULATION of a Pixel 6 sized touch screen in desktop Chrome, on this machine's GPU. Not a phone result.
import { chromium } from 'playwright-core'; const out = process.argv[2] ?? 'shots';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-unsafe-webgpu'] });
await Promise.all([['portrait', 412, 839], ['landscape', 863, 360]].map(async ([n, width, height]) => {
  const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }), p = await c.newPage(), log = []; p.on('console', m => ['error', 'warning'].includes(m.type()) && log.push(m.text().slice(0, 300))); p.on('pageerror', e => log.push(e.message));
  await p.goto('http://localhost:5178/?webgl'); await p.waitForFunction(() => window.__t?.cr.tris > 0, null, { timeout: 20000 }); await p.waitForTimeout(1500);
  const S = await c.newCDPSession(p), t = (type, x, y) => S.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), get = () => p.evaluate(() => ({ x: __t.cr.pos.x, z: __t.cr.pos.z, legs: __t.cr.params.legs, cam: Math.atan2(__t.cam.position.x - __t.ctl.target.x, __t.cam.position.z - __t.ctl.target.z), tris: __t.info.tris, calls: __t.info.calls, q: document.documentElement.dataset.q, be: __t.backend, stat: document.querySelector('#stat').textContent }));
  await p.screenshot({ path: `${out}/phone_${n}_emulated.jpg`, type: 'jpeg', quality: 88 }); const a = await get(), box = async s => p.locator(s).boundingBox();
  const k = await box('#stick'); await t('touchStart', k.x + 62, k.y + 62); await t('touchMove', k.x + 62, k.y + 8); await p.waitForTimeout(1200); const m = await get(); await t('touchEnd');
  const l = await box('#legs'); await t('touchStart', l.x + l.width * .45, l.y + l.height / 2); for (let i = 5; i <= 9; i++) { await t('touchMove', l.x + l.width * i / 10, l.y + l.height / 2); await p.waitForTimeout(60); } await t('touchEnd'); await p.waitForTimeout(500); const s = await get();
  await t('touchStart', width * .6, height * .62); for (let i = 1; i < 8; i++) { await t('touchMove', width * .6 - i * 14, height * .62); await p.waitForTimeout(30); } await t('touchEnd'); await p.waitForTimeout(300); const o = await get();
  console.log(n, JSON.stringify({ quality: a.q, backend: a.be, stat: a.stat, tris: a.tris, calls: a.calls, moved: +Math.hypot(m.x - a.x, m.z - a.z).toFixed(2), legs: [a.legs, s.legs], orbit: +(o.cam - s.cam).toFixed(2), log: [...new Set(log)] })); await c.close(); }));
await b.close();
