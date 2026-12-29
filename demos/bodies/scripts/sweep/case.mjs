// One worker process: node case.mjs bundleDir '<json cases>' -> one JSON line per case
import { pathToFileURL } from 'node:url'; import path from 'node:path';
const dir = process.argv[2], cases = JSON.parse(process.argv[3]), STEP = +(process.env.STEP ?? 6);
globalThis.location = { search: '?q=high', href: 'http://x/' }; globalThis.sessionStorage = { getItem: () => null }; globalThis.matchMedia = () => ({ matches: false });
let post; globalThis.self = globalThis; globalThis.postMessage = m => post(m);
await import(pathToFileURL(path.join(dir, 'mesher.js'))); const work = globalThis.onmessage ?? self.onmessage;
globalThis.Worker = class { postMessage(m) { setTimeout(() => { post = r => this.onmessage({ data: r }); work({ data: m }); }, 0); } };
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const { THREE, Creature, height } = await import(pathToFileURL(path.join(dir, 'creature.js')));
const hyp = Math.hypot, V = THREE.Vector3;

const { topology } = await import(new URL('topo.mjs', import.meta.url));
function sdf(p, x, y, z) { // same distance the mesher uses, in rest space
  if (p.t) { const X = x - p.a[0], Y = y - p.a[1], Z = z - p.a[2], k0 = hyp(X / p.b[0], Y / p.b[1], Z / p.b[2]), k1 = hyp(X / p.b[0] ** 2, Y / p.b[1] ** 2, Z / p.b[2] ** 2); return k1 < 1e-6 ? -p.rb : k0 * (k0 - 1) / k1; }
  const w = p.wx, bx = (p.b[0] - p.a[0]) / w, by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2], X = (x - p.a[0]) / w, Y = y - p.a[1], Z = z - p.a[2], h = Math.min(1, Math.max(0, (X * bx + Y * by + Z * bz) / (bx * bx + by * by + bz * bz))); return hyp(X - bx * h, Y - by * h, Z - bz * h) - (p.ra + (p.rb - p.ra) * h);
}
const { SCRIPT, drive } = await import(new URL('script.mjs', import.meta.url));
for (const c of cases) {
  const cr = new Creature(); globalThis.__cr = cr; Object.assign(cr.params, c); await cr.load(); cr.lookAt = null; const an = cr.an, g = cr.mesh.geometry, n = an.n ?? 0, ix = g.index.array.subarray(0, g.drawRange.count); let nV = 0; for (const i of ix) nV = Math.max(nV, i + 1);
  const P = g.getAttribute('position').array, N = g.getAttribute('normal').array, SI = g.getAttribute('skinIndex').array, SW = g.getAttribute('skinWeight').array, DA = g.getAttribute('dataA').array;
  const limbOf = an.limb ?? Array.from({ length: 30 }, (_, b) => (b < 14 ? -1 : (b - 14) >> 2)), partOf = an.part ?? Array.from({ length: 30 }, (_, b) => (b < 14 ? -1 : (b - 14) & 3)), nb = limbOf.length;
  const r = { ...c, ...topology(ix, nV, P), tris: ix.length / 3, meshMs: Math.round(cr.meshMs), flip: 0, stretch: 0, legBody: 0, thighBody: 0, legLeg: 0, slip: 0, pawOff: 0, pop: 0, legPop: 0, loose: 0, extra: 0, relift: 0, at: {} };
  const worst = (k, v, w) => { if (v > r[k]) { r[k] = v; r.at[k] = w; } };
  // limb vertices to test for passing through things; the seam where a limb leaves the trunk is excluded
  const probes = []; for (let v = 0; v < nV; v += 5) { let L = -1, w = 0, bp = 0, bw = 0; for (let s = 0; s < 4; s++) { const b = SI[v * 4 + s], q = SW[v * 4 + s], l = limbOf[b]; if (l >= 0) { if (L < 0 || L === l) { L = l; w += q; } if (q > bw) { bw = q; bp = b; } } } if (w > 0.985) probes.push([v, L, partOf[bp]]); }
  const trunk = an.prims.filter(p => limbOf[p.bone] < 0 && p.bone !== 7), limbs = []; an.prims.forEach(p => { const l = limbOf[p.bone]; if (l >= 0) (limbs[l] ??= []).push(p); });
  const M = Array.from({ length: cr.bones.length }, () => new THREE.Matrix4()), I = M.map(() => new THREE.Matrix4()), pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), q = new V();
  const at = (p, x, y, z) => { const e = I[p.bone].elements; return sdf(p, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); };
  for (let i = 0; i < 90; i++) cr.update(1 / 60, new THREE.Vector2(0, 0), false); // sliders ease in: measure the settled body
  cr.place(0, -4, 0); const used = new Set(); for (let q = 0; q < nV * 4; q++) if (SW[q] > 0) used.add(SI[q]); // bones that carry no skin do not matter
  let held = null, head = 0, f = 0, H = []; const feet = cr.feet(), was = feet.map(() => null);
  for (const seg of SCRIPT) { const [name, dur, , run, turn, rough] = seg;
    const steps = feet.map(() => 0); let down = feet.map(() => 9); 
    for (let i = 0; i < dur * 60; i++, f++) {
      if (hyp(cr.pos.x, cr.pos.z) > 15 && !turn && !rough) head = Math.atan2(-cr.pos.x, -cr.pos.z) * 0.02 + head * 0.98; const { dh, mag } = drive(seg, i); head += dh; cr.stamina = Math.max(cr.stamina, 0.7);
      cr.update(1 / 60, new THREE.Vector2(Math.sin(head) * mag, Math.cos(head) * mag), !!run); const w = `${name} ${(i / 60).toFixed(2)}s`;
      // feet
      feet.forEach((l, k) => { const o = was[k], d = !l.swing; down[k] += 1 / 60; if (d && o?.d) worst('slip', hyp(l.foot.x - o.x, l.foot.z - o.z) * 1000, w + ' leg' + k); if (!d && o?.d) { steps[k]++; if (down[k] < 0.06) worst('relift', 1, w + ' leg' + k); } if (d && o && !o.d) down[k] = 0; was[k] = { d, x: l.foot.x, z: l.foot.z };
        if (d) { const b = an.pawBone ? an.pawBone[k] : 17 + k * 4; worst('pawOff', hyp(cr.bones[b].matrix.elements[12] - l.foot.x, cr.bones[b].matrix.elements[14] - l.foot.z) * 1000, w + ' leg' + k); } });
      // joints, seen from the moving body: sudden change of velocity between frames
      const s = Math.sin(cr.yaw), k = Math.cos(cr.yaw), J = cr.bones.map(b => { const e = b.matrix.elements, x = e[12] - cr.pos.x, z = e[14] - cr.pos.z; return [x * k - z * s, e[13] , x * s + z * k]; }), live = J.length; H.push(J); if (H.length > 5) H.shift(); // a pop is a joint that leaves the smooth curve through its neighbours in time (two frames either side)
      if (H.length === 5) for (let j = 0; j < live; j++) if (used.has(j)) worst(limbOf[j] >= 0 ? 'legPop' : 'pop', hyp(...[0, 1, 2].map(c => H[2][j][c] - (4 * (H[1][j][c] + H[3][j][c]) - H[0][j][c] - H[4][j][c]) / 6)) * 1000, w + ' bone' + j);
      if (f % STEP) continue;
      cr.bones.forEach((b, j) => { M[j].multiplyMatrices(b.matrix, cr.mesh.skeleton.boneInverses[j]); I[j].copy(M[j]).invert(); });
      for (let v = 0; v < nV; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = N[v * 3], b = N[v * 3 + 1], d = N[v * 3 + 2]; let X = 0, Y = 0, Z = 0, A = 0, B = 0, D = 0; for (let t = 0; t < 4; t++) { const w = SW[v * 4 + t]; if (!w) continue; const e = M[SI[v * 4 + t]].elements; X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); A += w * (e[0] * a + e[4] * b + e[8] * d); B += w * (e[1] * a + e[5] * b + e[9] * d); D += w * (e[2] * a + e[6] * b + e[10] * d); } pos[v * 3] = X; pos[v * 3 + 1] = Y; pos[v * 3 + 2] = Z; nor[v * 3] = A; nor[v * 3 + 1] = B; nor[v * 3 + 2] = D; }
      // parts fixed to the skin (spikes, claws, tail fan, ears) must stay where they grow from
      cr.group.updateMatrixWorld(true); held ??= [['spike', cr.at.nubs], ['claw', cr.at.claws], ['fan', [cr.at.fan]], ['ear', cr.at.ears]].flatMap(([name, L]) => L.map((o, i) => ({ name: name + i, o })).filter(h => h.o.visible)).map(h => { const e = h.o.matrixWorld.elements; let v = 0, best = 9; for (let i = 0; i < nV; i++) { const d = hyp(pos[i * 3] - e[12], pos[i * 3 + 1] - e[13], pos[i * 3 + 2] - e[14]); if (d < best) { best = d; v = i; } } return { ...h, v, d0: best }; });
      for (const h of held) { const e = h.o.matrixWorld.elements; worst('loose', Math.abs(hyp(pos[h.v * 3] - e[12], pos[h.v * 3 + 1] - e[13], pos[h.v * 3 + 2] - e[14]) - h.d0) * 1000, w + ' ' + h.name); }
      let cells = null; const C = 0.04, ck = (x, y, z) => ((x + 512) | 0) * 1048576 + ((y + 512) | 0) * 1024 + ((z + 512) | 0);
      const seen = f => { // can this triangle be seen? cast rays all round through the posed mesh; two or more must get out
        if (!cells) { cells = new Map(); for (let t = 0; t < ix.length; t += 3) { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { const v = (pos[ix[t + k] * 3 + c] - [cr.pos.x, 0, cr.pos.z][c]) / C; lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); } for (let x = Math.floor(lo[0]); x <= hi[0]; x++) for (let y = Math.floor(lo[1]); y <= hi[1]; y++) for (let z = Math.floor(lo[2]); z <= hi[2]; z++) { const q = ck(x, y, z); (cells.get(q) ?? cells.set(q, []).get(q)).push(t); } } }
        const v = [0, 1, 2].map(k => ix[f * 3 + k] * 3), o = [0, 1, 2].map(c => (pos[v[0] + c] + pos[v[1] + c] + pos[v[2] + c]) / 3 - [cr.pos.x, 0, cr.pos.z][c]); let out = 0;
        for (let r = 0; r < 26; r++) { const y = 1 - (2 * r + 1) / 26, h = Math.sqrt(1 - y * y), an2 = r * 2.39996, d = [Math.cos(an2) * h, y, Math.sin(an2) * h]; let hit = false; const done = new Set();
          for (let s = 0.002; s < 0.5 && !hit; s += C / 2) { const L = cells.get(ck(Math.floor((o[0] + d[0] * s) / C), Math.floor((o[1] + d[1] * s) / C), Math.floor((o[2] + d[2] * s) / C))); if (!L) continue; for (const t of L) { if (t === f * 3 || done.has(t)) continue; done.add(t); const A = ix[t] * 3, B = ix[t + 1] * 3, D = ix[t + 2] * 3; if (v.includes(A) || v.includes(B) || v.includes(D)) continue;
              const px = pos[A] - cr.pos.x, py = pos[A + 1], pz = pos[A + 2] - cr.pos.z, e1x = pos[B] - pos[A], e1y = pos[B + 1] - py, e1z = pos[B + 2] - pos[A + 2], e2x = pos[D] - pos[A], e2y = pos[D + 1] - py, e2z = pos[D + 2] - pos[A + 2], hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-12) continue;
              const sx = o[0] - px, sy = o[1] - py, sz = o[2] - pz, u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (w < 0 || u + w > 1) continue; const tt = (e2x * qx + e2y * qy + e2z * qz) / det; if (tt > 0.0015) { hit = true; break; } } }
          if (!hit && ++out > 1) return true; } return false; };
      const local = v => { const x = pos[v * 3] - cr.pos.x, z = pos[v * 3 + 2] - cr.pos.z, s = Math.sin(cr.yaw), k = Math.cos(cr.yaw); return [x * k - z * s, pos[v * 3 + 1] - height(cr.pos.x, cr.pos.z), x * s + z * k].map(q => q.toFixed(2)); };
      const bad = new Map(); let tag = 0; const fp = [], ff = a => { while (fp[a] !== a) a = fp[a] = fp[fp[a]]; return a; }, area = [], where = [];
      for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], d = ix[t + 2]; if (DA[a * 4 + 1] > 0.02 || DA[b * 4 + 1] > 0.02) continue; // mouth lining closes on itself by design
        const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2], ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az, vx = pos[d * 3] - ax, vy = pos[d * 3 + 1] - ay, vz = pos[d * 3 + 2] - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, dot = nx * (nor[a * 3] + nor[b * 3] + nor[d * 3]) + ny * (nor[a * 3 + 1] + nor[b * 3 + 1] + nor[d * 3 + 1]) + nz * (nor[a * 3 + 2] + nor[b * 3 + 2] + nor[d * 3 + 2]);
        const L = Math.max(hyp(ux, uy, uz), hyp(vx, vy, vz), hyp(ux - vx, uy - vy, uz - vz)); if (L > 0.02) { const e = (i, j) => hyp(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]), L0 = Math.max(e(a, b), e(a, d), e(b, d)); worst('stretch', L / L0, w + ' ' + [ax, ay, az].map((v, i) => (v - [cr.pos.x, 0, cr.pos.z][i]).toFixed(2)) + ' bone' + SI[a * 4]); }
        if (dot < 0) { if (!seen(t / 3)) continue; // skin folded shut in a crease cannot be seen, from any direction
          const id = tag++; fp.push(id); area.push(hyp(nx, ny, nz) / 2 * 1e4); where.push(a); for (const v of [a, b, d]) { const o = bad.get(v); if (o === undefined) bad.set(v, id); else { const x = ff(o), y = ff(id); if (x !== y) { fp[x] = y; area[y] += area[x]; } } } } }
      if (process.env.DUMP === `${name} ${(i / 60).toFixed(2)}`) { const h = {}; where.forEach((v, i) => { const q = [0, 1, 2].map(c => (Math.round(P[v * 3 + c] / 0.08) * 0.08).toFixed(2)).join(',') + ' bones ' + [0, 1, 2, 3].filter(t => SW[v * 4 + t] > 0.05).map(t => SI[v * 4 + t] + ':' + SW[v * 4 + t].toFixed(1)); h[q] = (h[q] ?? 0) + 1; }); console.error(Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => x.join('  x')).join('\n')); }
      for (let i = 0; i < tag; i++) if (fp[i] === i) { const v = where[i]; worst('flip', area[i], w + ' bone' + SI[v * 4] + ' at ' + local(v) + ' rest ' + [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]].map(x => x.toFixed(2))); }
      for (const [v, L, part] of probes) { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; let d = 9; for (const p of trunk) d = Math.min(d, at(p, x, y, z)); const outer = (nor[v * 3] * Math.cos(cr.yaw) - nor[v * 3 + 2] * Math.sin(cr.yaw)) * (L % 2 ? -1 : 1) > 0.4; if (part || outer) worst(part ? 'legBody' : 'thighBody', -d * 1000, w + ' leg' + L + ' part' + part); d = 9; for (let l = 0; l < limbs.length; l++) if (l !== L && limbs[l]) for (const p of limbs[l]) if ((partOf[p.bone] || part)) d = Math.min(d, at(p, x, y, z)); worst('legLeg', -d * 1000, w + ' leg' + L + ' part' + part); }
    }
    if (seg[2] && !rough && feet.length) { const d = Math.max(...steps) - Math.min(...steps); if (d > 1) worst("extra", d - 1, name + ' steps ' + steps); }
  }
  for (const k in r) if (typeof r[k] === 'number' && !(k in c)) r[k] = +r[k].toFixed(2); console.log(JSON.stringify(r));
}
process.exit(0);
