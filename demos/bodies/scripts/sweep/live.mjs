// Change the body while it lives: drag each slider standing and running, then switch bodies on the move. node live.mjs bundleDir kinds
// Reports the biggest single-frame move of any skin-bearing joint, seen from the moving body, that is not explained by the slider itself.
import { pathToFileURL } from 'node:url'; import path from 'node:path';
const dir = process.argv[2]; globalThis.location = { search: '?q=high', href: 'http://x/' }; globalThis.sessionStorage = { getItem: () => null }; globalThis.matchMedia = () => ({ matches: false });
let post; globalThis.self = globalThis; globalThis.postMessage = m => post(m); await import(pathToFileURL(path.join(dir, 'mesher.js'))); const work = globalThis.onmessage;
globalThis.Worker = class { postMessage(m) { setTimeout(() => { post = r => this.onmessage({ data: r }); work({ data: m }); }, 0); } }; let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const { THREE, Creature } = await import(pathToFileURL(path.join(dir, 'creature.js'))), all = process.argv[3].split(',');
for (const kind of all) { const cr = new Creature(); Object.assign(cr.params, { kind, body: .45, legs: .45, heart: .45 }); await cr.load(); cr.lookAt = null; let H = [], worst = {}, f = 0, bad = 0;
  const step = async (tag, mag, run) => { cr.stamina = Math.max(cr.stamina, .7); const a = Math.hypot(cr.pos.x, cr.pos.z) > 14 ? Math.atan2(-cr.pos.x, -cr.pos.z) : cr.yaw; cr.update(1 / 60, new THREE.Vector2(Math.sin(a) * mag, Math.cos(a) * mag), run); await new Promise(r => setTimeout(r, 0)); f++;
    const s = Math.sin(cr.yaw), k = Math.cos(cr.yaw), n = 14 + (cr.legs.length * 8 || 16), J = cr.bones.slice(0, n).map(b => { const e = b.matrix.elements, x = e[12] - cr.pos.x, z = e[14] - cr.pos.z; if (!Number.isFinite(e[12] + e[13] + e[14])) bad++; return [x * k - z * s, e[13], x * s + z * k]; });
    H.push(J); if (H.length > 5) H.shift(); if (H.length === 5 && tag) for (let j = 0; j < n; j++) { const d = Math.hypot(...[0, 1, 2].map(c => H[2][j][c] - (4 * (H[1][j][c] + H[3][j][c]) - H[0][j][c] - H[4][j][c]) / 6)) * 1000; if (d > (worst[tag]?.[0] ?? -1)) worst[tag] = [Math.round(d), j]; } };
  for (let i = 0; i < 240; i++) await step('', 1, true); for (let i = 0; i < 90; i++) await step('', 0, false);
  for (const [mode, mag, run] of [['standing', 0, false], ['running', 1, true]]) for (const s of ['legs', 'body', 'heart']) { for (let i = 0; i < 60; i++) { cr.params[s] = .45 + .45 * Math.sin(i / 60 * Math.PI * 2); if (i % 6 === 0) cr.rebuild(1.55); await step(`${mode} ${s}`, mag, run); } cr.params[s] = .45; cr.rebuild(1); for (let i = 0; i < 40; i++) await step(`${mode} ${s}`, mag, run); }
  for (const to of all) { cr.params.kind = to; cr.rebuild(1); for (let i = 0; i < 50; i++) { H = []; await step('', 1, true); } if (cr.an.kind !== to) bad++; }
  console.log(kind.padEnd(8), Object.entries(worst).map(([k, [d, j]]) => `${k} ${d}mm b${j}`).join(' | '), '| switches', bad ? `BAD ${bad}` : 'ok'); }
