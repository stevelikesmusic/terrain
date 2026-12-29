// Sweep each slider over 1 s while standing: biggest single-frame hip step, and belly clearance at a run.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto('http://localhost:5178/?q=high'); await p.waitForFunction(() => window.__t?.cr.tris > 0);
console.log(await p.evaluate(async () => { const T = __t, c = T.cr, out = []; await new Promise(r => setTimeout(r, 1000));
  for (const k of ['legs', 'body', 'heart']) for (const [a, z] of [[0, 1], [1, 0]]) { T.set({ body: .45, legs: .45, heart: .45, [k]: a }); await new Promise(r => setTimeout(r, 1000)); const el = document.querySelector('#' + k); let last = null, mx = 0, tot = 0, n = 0; const t0 = performance.now();
    while (performance.now() - t0 < 1700) { await new Promise(r => requestAnimationFrame(r)); const u = Math.min(1, (performance.now() - t0) / 1000); if (u < 1) { el.value = a + (z - a) * u; el.dispatchEvent(new Event('input')); } const y = c.bones[0].matrix.elements[13]; if (last !== null) { mx = Math.max(mx, Math.abs(y - last)); tot += Math.abs(y - last); n++; } last = y; } out.push(`${k} ${a}->${z}: hip travel ${(tot * 1000).toFixed(0)}mm over ${n} frames, biggest step ${(mx * 1000).toFixed(1)}mm`); }
  return out.join('\n'); }));
// arrow keys after a real slider drag; keyboard focus still adjusts it
const bx = await p.locator('#body').boundingBox(); await p.mouse.move(bx.x + 100, bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + 140, bx.y + bx.height / 2, { steps: 4 }); await p.mouse.up();
const g = () => p.evaluate(() => [__t.cr.params.body, +__t.cr.pos.x.toFixed(2), +__t.cr.pos.z.toFixed(2)]), a = await g(); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(900); await p.keyboard.up('ArrowRight'); const c = await g(); await p.focus('#body'); await p.keyboard.press('ArrowRight'); console.log('drag then ArrowRight', a, '->', c, 'focused slider + ArrowRight ->', (await g())[0]);
await b.close();
