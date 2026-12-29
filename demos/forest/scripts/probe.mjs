// Foot slip, leg stretch and frame pacing, measured in the running page. node scripts/probe.mjs [query]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://localhost:5178/?' + (process.argv[2] ?? 'q=low')); await p.waitForFunction(() => window.__t?.cr.tris > 0, null, { timeout: 20000 });
console.log(await p.evaluate(async () => { const T = window.__t, cr = T.cr, out = []; const upd = cr.update.bind(cr); let on = false; const V = cr.pos.constructor;
  let lift = 0, st = 0, bad = 0, slip = 0, gap = 0, below = 0, n = 0; const tip = new V(), last = [], c = new V();
  T.renderer.setAnimationLoop(null);
  for (const s of [[.45, .45, .45], [0, 0, 0], [0, 1, 0], [1, 0, 1], [1, 1, 1]]) for (const run of [false, true]) {
    T.set({ body: s[0], legs: s[1], heart: s[2] }); const want = cr.meshMs; await new Promise(r => setTimeout(r, 600)); cr.stamina = 1; cr.place(0, -12, 0); slip = gap = below = n = lift = st = bad = 0; let dist = 0, gait = '', swings = 0, was = []; last.length = 0;
    for (let f = 0; f < 420; f++) { const pz = cr.pos.clone(); cr.stamina = Math.max(cr.stamina, .5); upd(1 / 60, { x: Math.sin(f / 70) * .8, y: Math.cos(f / 70), length: () => 1 }, run); dist += cr.pos.distanceTo(pz); gait = cr.gait;
      cr.feet().forEach((l, i) => { const o = 14 + i * 4, m = k => cr.bones[o + k].matrix, at = (k, j) => c.clone().fromArray(cr.an.joints[j]).sub(c.clone().fromArray(cr.an.joints[o + k])).applyMatrix4(m(k)), org = k => new V().setFromMatrixPosition(m(k));
        for (let k = 0; k < 3; k++) gap = Math.max(gap, at(k, o + k + 1).distanceTo(org(k + 1))); const q = l.foot.clone(); const pw = org(3); if (!l.swing) { lift = Math.max(lift, Math.hypot(pw.x - q.x, pw.z - q.z)); st++; if (Math.hypot(pw.x - q.x, pw.z - q.z) > .03) bad++; } if (!l.swing && last[i] && !was[i]) slip = Math.max(slip, q.distanceTo(last[i])); if (l.swing && !was[i]) swings++; last[i] = q; was[i] = l.swing; below = Math.max(below, T.height(q.x, q.z) - q.y); }); }
    out.push(`${s} ${run ? 'run ' : 'walk'} gait=${gait} speed=${(dist / 7).toFixed(2)}m/s steps/s/leg=${(swings / 28).toFixed(2)} slip/frame=${(slip * 1000).toFixed(1)}mm jointGap=${(gap * 1000).toFixed(1)}mm pawOffTarget max=${(lift * 1000).toFixed(0)}mm, >3cm in ${(bad / st * 100).toFixed(1)}% of stance below=${(below * 1000).toFixed(1)}mm`); }
  return out.join('\n'); })); await b.close();
