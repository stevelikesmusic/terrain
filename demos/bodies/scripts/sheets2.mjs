// Walk and run contact sheets for every body: node scripts/sheets2.mjs [outDir] [kinds]. Six side frames through the stride, then front, rear and low rear.
import { execFile } from 'node:child_process';
const out = process.argv[2] ?? 'shots2', job = (k, d) => new Promise((ok, no) => { const set = { kind: k, body: .5, legs: .5, heart: .5, do: d }, t0 = 1.5, dt = d === 'run' ? .1 : .17, z = k === 'quad' ? 1 : k === 'biped' ? 1.4 : 1.25;
  const list = [...Array.from({ length: 6 }, (_, i) => ({ ...set, t: t0 + i * dt, view: 'side', zoom: z })), ...['front', 'rear', 'top'].map((view, i) => ({ ...set, t: t0 + .2 + i * .15, view, zoom: k === 'biped' ? 1.4 : 1 }))];
  execFile('node', ['scripts/look.mjs', `${out}/${k}_${d}.jpg`, 'cols=3', 'w=560', JSON.stringify(list)], (e, so) => (e ? no(e) : (console.log(so.trim()), ok()))); });
for (const k of (process.argv[3] ?? 'biped,quad,hex,serpent').split(',')) await Promise.all([job(k, 'walk'), job(k, 'run')]);
